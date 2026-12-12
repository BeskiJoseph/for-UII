import {
  BadRequestException,
  ConflictException,
  Controller,
  Delete,
  ForbiddenException,
  Get,
  Header,
  HttpCode,
  Inject,
  NotFoundException,
  Param,
  Post,
  Put,
  Query,
  Req,
  Res,
} from "@nestjs/common";
import { randomUUID } from "node:crypto";
import type { FastifyReply, FastifyRequest } from "fastify";
import sharp from "sharp";
import { z } from "zod";
import { Auth, ClientIp, Ctx } from "../common/auth.decorator.js";
import type { AuthContext } from "../common/auth.types.js";
import { AuditService } from "../common/audit.service.js";
import { SessionService } from "../common/session.service.js";
import { StorageService } from "../common/storage.service.js";
import { parse } from "../common/zod.js";
import { layoutDto, panelSizeMm, productDto, studioDto, type Region } from "../catalogue/serializers.js";
import { PrismaService } from "../prisma/prisma.service.js";
import { mmToPx } from "../designs/designs.controller.js";
import type { Layout, Product } from "../generated/prisma/client.js";
import { RasterizeError, rasterizeUpload } from "./rasterize.js";

const regionSchema = z.object({
  id: z.string().trim().min(1).max(60),
  type: z.enum(["text", "image"]),
  x: z.coerce.number().min(0),
  y: z.coerce.number().min(0),
  width: z.coerce.number().min(1),
  height: z.coerce.number().min(1),
  label: z.string().trim().min(1).max(60),
  maxChars: z.coerce.number().int().min(1).max(500).optional(),
  defaultFontFamily: z.string().trim().max(80).optional(),
  defaultFontSize: z.coerce.number().min(6).max(300).optional(),
  lineHeight: z.coerce.number().min(0.6).max(3).optional(),
  charSpacing: z.coerce.number().min(-100).max(1000).optional(),
  defaultColor: z.string().trim().regex(/^#[0-9a-fA-F]{6}$/).optional(),
  aspectLock: z.boolean().optional(),
  align: z.enum(["left", "center", "right"]).optional(),
  defaultBold: z.boolean().optional(),
  defaultItalic: z.boolean().optional(),
});

const createSchema = z.object({
  productId: z.string().uuid(),
  name: z.string().trim().min(2).max(80),
  category: z.string().trim().max(60).optional(),
  description: z.string().trim().max(300).optional(),
  authorId: z.string().uuid().optional(),
});

/** What the studio saves: the canvas contents per panel plus the editable areas derived from them. */
const designSchema = z.object({
  name: z.string().trim().min(2, "Give the design a name.").max(80),
  category: z.string().trim().max(60).optional(),
  description: z.string().trim().max(300).optional(),
  authorId: z.string().uuid().optional(),
  document: z.record(
    z.string(),
    z.object({
      bg: z.string().regex(/^#[0-9a-fA-F]{6}$/, "Use a colour like #FBF7F1."),
      objects: z.array(z.record(z.string(), z.unknown())).max(400, "That panel has too many elements."),
    }),
  ),
  regions: z.record(z.string(), z.array(regionSchema)),
});

const reviewSchema = z.object({
  decision: z.enum(["approve", "request_changes", "reject"]),
  note: z.string().trim().max(2000).optional(),
});

const money = z.object({ amount: z.coerce.number().int().min(1, "Enter a price.").max(10_000_00) });
const priceSchema = z.object({ US: money });

const ASSET_NAME = /^[0-9a-f-]{36}$/i;

function quantizeWidth(w: string | undefined, max: number, defaultW: number): number {
  const num = Math.min(max, Math.max(80, Number(w) || defaultW));
  // Snap to nearest 50px bucket to maximize cache hits and prevent CPU exhaustion via resizing fuzzing
  return Math.round(num / 50) * 50;
}

@Controller()
export class LayoutsController {
  constructor(
    @Inject(PrismaService) private readonly prisma: PrismaService,
    @Inject(StorageService) private readonly storage: StorageService,
    @Inject(SessionService) private readonly sessions: SessionService,
  ) {}

  private async isStaffCaller(req: FastifyRequest): Promise<boolean> {
    const token = req.cookies?.["pg_staff"];
    if (!token) return false;
    const session = await this.sessions.resolve(token, "staff");
    return session !== null;
  }

  /**
   * Public: the live designs a customer can start from. For one card size when `productSlug` is given,
   * otherwise every live design (the "Ready-made designs" page), newest first.
   */
  @Get("layouts")
  async list(@Query("productSlug") productSlug?: string) {
    let productId: string | undefined;
    if (productSlug) {
      const product = await this.prisma.product.findUnique({ where: { slug: productSlug } });
      if (!product) throw new NotFoundException("Card not found.");
      productId = product.id;
    }
    const rows = await this.prisma.layout.findMany({
      where: { enabled: true, ...(productId ? { productId } : { product: { enabled: true } }) },
      orderBy: productId ? [{ sortOrder: "asc" }, { createdAt: "asc" }] : [{ publishedAt: "desc" }, { createdAt: "desc" }],
      take: 200,
      select: {
        id: true,
        productId: true,
        name: true,
        category: true,
        description: true,
        coverFile: true,
        backgroundFiles: true,
        regions: true,
        price: true,
        enabled: true,
        sortOrder: true,
        sample: true,
      },
    });
    return rows.map((r) => layoutDto(r as unknown as Layout));
  }

  @Get("layouts/:id")
  async one(@Param("id") id: string) {
    const l = await this.prisma.layout.findUnique({
      where: { id },
      select: {
        id: true,
        productId: true,
        name: true,
        category: true,
        description: true,
        coverFile: true,
        backgroundFiles: true,
        regions: true,
        price: true,
        enabled: true,
        sortOrder: true,
        sample: true,
      },
    });
    if (!l || !l.enabled) throw new NotFoundException("Layout not found.");
    return layoutDto(l as unknown as Layout);
  }

  /** Public preview of a layout's flattened background (so the storefront/studio can show it without auth). */
  @Get("layouts/:id/panels/:panelId/preview")
  async preview(
    @Param("id") id: string,
    @Param("panelId") panelId: string,
    @Query("w") w: string | undefined,
    @Req() req: FastifyRequest,
    @Res() res: FastifyReply,
  ) {
    const l = await this.prisma.layout.findUnique({
      where: { id },
      select: { id: true, enabled: true, backgroundFiles: true },
    });
    if (!l) throw new NotFoundException();
    const isStaff = await this.isStaffCaller(req);
    if (!l.enabled && !isStaff) throw new NotFoundException("Layout not found.");
    res.header(
      "Cache-Control",
      l.enabled ? "public, max-age=86400, stale-while-revalidate=604800" : "private, no-cache, no-store",
    );

    const key = (l.backgroundFiles as Record<string, string>)[panelId];
    if (!key) throw new NotFoundException("No background for that panel yet.");

    const width = quantizeWidth(w, 1600, 800);
    if (width <= 480) {
      const thumbKey = `layouts/${id}/${panelId}-preview-480.jpg`;
      const thumb = await this.storage.get(thumbKey).catch(() => null);
      if (thumb) {
        return res.header("Content-Type", "image/jpeg").send(thumb);
      }
    }

    const source = await this.storage.get(key);
    const buf = await sharp(source, { limitInputPixels: 120_000_000 })
      .resize({ width })
      .jpeg({ quality: 85 })
      .toBuffer();

    if (width <= 480 && l.enabled) {
      await this.storage.put(`layouts/${id}/${panelId}-preview-480.jpg`, buf, "image/jpeg").catch(() => {});
    }

    return res.header("Content-Type", "image/jpeg").send(buf);
  }

  /** Public cover/showcase image for a layout. 404 when none is set, so callers fall back to the front preview. */
  @Get("layouts/:id/cover")
  async cover(
    @Param("id") id: string,
    @Query("w") w: string | undefined,
    @Req() req: FastifyRequest,
    @Res() res: FastifyReply,
  ) {
    const l = await this.prisma.layout.findUnique({
      where: { id },
      select: { id: true, enabled: true, coverFile: true },
    });
    if (!l?.coverFile) throw new NotFoundException("No cover image.");
    const isStaff = await this.isStaffCaller(req);
    if (!l.enabled && !isStaff) throw new NotFoundException("Layout not found.");
    res.header(
      "Cache-Control",
      l.enabled ? "public, max-age=86400, stale-while-revalidate=604800" : "private, no-cache, no-store",
    );

    const width = quantizeWidth(w, 1600, 800);
    if (width <= 480) {
      const thumbKey = `layouts/${id}/cover-480.jpg`;
      const thumb = await this.storage.get(thumbKey).catch(() => null);
      if (thumb) {
        return res.header("Content-Type", "image/jpeg").send(thumb);
      }
    }

    const source = await this.storage.get(l.coverFile);
    const buf = await sharp(source, { limitInputPixels: 120_000_000 })
      .resize({ width, withoutEnlargement: true })
      .jpeg({ quality: 82 })
      .toBuffer();

    if (width <= 480 && l.enabled) {
      await this.storage.put(`layouts/${id}/cover-480.jpg`, buf, "image/jpeg").catch(() => {});
    }

    return res.header("Content-Type", "image/jpeg").send(buf);
  }

  /**
   * The flattened background at full print resolution (PNG, untouched). The customer editor composes the finished
   * 300 dpi print file on top of this, so a resized preview would print soft. Live designs only.
   */
  @Get("layouts/:id/panels/:panelId/background")
  @Auth({ audience: "any" }) // signed-in people only; the full-size file is never served anonymously
  @Header("Cache-Control", "private, no-store")
  async background(@Param("id") id: string, @Param("panelId") panelId: string, @Res() res: FastifyReply) {
    const l = await this.prisma.layout.findUnique({ where: { id } });
    if (!l || !l.enabled) throw new NotFoundException();
    const key = (l.backgroundFiles as Record<string, string>)[panelId];
    if (!key) throw new NotFoundException("No background for that panel yet.");
    return res.header("Content-Type", "image/png").send(await this.storage.get(key));
  }

  /** The uploaded artwork under a panel's canvas (PNG, so transparency survives). Unguessable id, like the preview. */
  @Get("layouts/:id/panels/:panelId/art")
  async art(
    @Param("id") id: string,
    @Param("panelId") panelId: string,
    @Query("w") w: string | undefined,
    @Req() req: FastifyRequest,
    @Res() res: FastifyReply,
  ) {
    const l = await this.prisma.layout.findUnique({
      where: { id },
      select: { id: true, enabled: true, artFiles: true },
    });
    if (!l) throw new NotFoundException();
    const isStaff = await this.isStaffCaller(req);
    if (!l.enabled && !isStaff) throw new NotFoundException("Layout not found.");
    res.header(
      "Cache-Control",
      l.enabled ? "public, max-age=86400, stale-while-revalidate=604800" : "private, no-cache, no-store",
    );

    const key = (l.artFiles as Record<string, string>)[panelId];
    if (!key) throw new NotFoundException("No artwork for that panel.");
    const width = quantizeWidth(w, 2400, 1200);
    const buf = await sharp(await this.storage.get(key), { limitInputPixels: 120_000_000 })
      .resize({ width, withoutEnlargement: true })
      .png()
      .toBuffer();
    return res.header("Content-Type", "image/png").send(buf);
  }

  /** A photo a designer placed on the canvas. Ids are random and never reused, so these can be cached for good. */
  @Get("layouts/:id/assets/:name")
  async asset(
    @Param("id") id: string,
    @Param("name") name: string,
    @Req() req: FastifyRequest,
    @Res() res: FastifyReply,
  ) {
    if (!ASSET_NAME.test(name)) throw new NotFoundException();
    const l = await this.prisma.layout.findUnique({ where: { id }, select: { enabled: true } });
    if (!l) throw new NotFoundException();
    const isStaff = await this.isStaffCaller(req);
    if (!l.enabled && !isStaff) throw new NotFoundException("Layout not found.");
    res.header(
      "Cache-Control",
      l.enabled ? "public, max-age=31536000, immutable" : "private, no-cache, no-store",
    );
    const buf = await this.storage.get(`layouts/${id}/assets/${name}.png`).catch(() => {
      throw new NotFoundException();
    });
    return res.header("Content-Type", "image/png").send(buf);
  }
}



type LayoutWithRefs = Layout & { product: Product; author: { id: string; name: string } | null };

/**
 * The Design studio's API. Designers and admins create and edit designs in the studio and publish them
 * directly (no review step). A designer sees and edits only their own; an admin sees and edits everything.
 * Customers only ever see published designs (through LayoutsController above).
 */
@Controller("admin/layouts")
@Auth({ audience: "staff", roles: ["DESIGNER"] })
export class AdminLayoutsController {
  constructor(
    @Inject(PrismaService) private readonly prisma: PrismaService,
    @Inject(StorageService) private readonly storage: StorageService,
    @Inject(AuditService) private readonly audit: AuditService,
  ) {}

  /* ---------- who may do what ---------- */

  /** The admin (owner) sees and edits every design, not just their own. */
  private isManager(ctx: AuthContext) {
    return ctx.user.role === "ADMIN";
  }

  private async load(ctx: AuthContext, id: string): Promise<LayoutWithRefs> {
    const l = await this.prisma.layout.findUnique({
      where: { id },
      include: { product: true, author: { select: { id: true, name: true } } },
    });
    // Someone else's design is a 404, so a designer cannot even tell it exists.
    if (!l || (!this.isManager(ctx) && l.authorId !== ctx.user.id)) throw new NotFoundException();
    return l;
  }

  /**
   * A designer edits only their own template, and only while it is a draft or has changes requested.
   * The admin edits any template that is not waiting for review, live, or archived (take a live one offline first).
   */
  private assertCanEdit(ctx: AuthContext, l: Layout) {
    if (this.isManager(ctx)) {
      if (l.status === "PUBLISHED") throw new ForbiddenException("This template is live. Take it offline before editing it.");
      if (l.status === "SUBMITTED") throw new ForbiddenException("This template is waiting for review. Approve it or ask for changes first.");
      if (l.status === "ARCHIVED") throw new ForbiddenException("This template is archived. Duplicate it to make a new one.");
      return;
    }
    if (l.authorId !== ctx.user.id) throw new ForbiddenException("You can only edit your own templates.");
    if (l.status === "DRAFT" || l.status === "CHANGES_REQUESTED") return;
    throw new ForbiddenException(
      l.status === "SUBMITTED"
        ? "This template is waiting for review. Withdraw it to keep editing."
        : "This template can no longer be edited. Duplicate it to make a new version.",
    );
  }

  private async saveStatus(id: string, data: Record<string, unknown>) {
    return this.prisma.layout.update({ where: { id }, data: data as never, include: { author: { select: { id: true, name: true } } } });
  }

  private expectAllBackgrounds(l: LayoutWithRefs, field = "backgroundFiles") {
    const files = l.backgroundFiles as Record<string, string>;
    const missing = l.product.panels.filter((p) => !files[p]);
    if (missing.length) {
      const message = `Save the design first. These panels have no finished background yet: ${missing.join(", ")}.`;
      throw new BadRequestException({ statusCode: 400, message, fields: { [field]: "Every panel needs a finished background first." } });
    }
  }

  /* ---------- reading ---------- */

  @Get()
  async list(@Ctx() ctx: AuthContext, @Query("productId") productId?: string, @Query("status") status?: string, @Query("mine") mine?: string) {
    const ownOnly = mine === "1" || !this.isManager(ctx);
    const rows = await this.prisma.layout.findMany({
      where: {
        ...(productId ? { productId } : {}),
        ...(status ? { status: status as never } : {}),
        ...(ownOnly ? { authorId: ctx.user.id } : {}),
      },
      orderBy: [{ updatedAt: "desc" }],
      take: 500,
      select: {
        id: true,
        productId: true,
        name: true,
        category: true,
        description: true,
        coverFile: true,
        backgroundFiles: true,
        regions: true,
        price: true,
        enabled: true,
        sortOrder: true,
        sample: true,
        status: true,
        version: true,
        reviewNote: true,
        submittedAt: true,
        decidedAt: true,
        artFiles: true,
        author: { select: { id: true, name: true } },
      },
    });
    return rows.map((l) => studioDto(l as unknown as Layout, l.author));
  }

  /** The card sizes a design can be made for. Read-only, so designers do not need catalogue permission. */
  @Get("cards")
  async cards() {
    const rows = await this.prisma.product.findMany({ orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }] });
    return rows.map(productDto);
  }

  /** Active staff designers who can be credited for templates (admin only). */
  @Get("designers")
  @Auth({ audience: "staff", roles: ["ADMIN"] })
  async designers() {
    const rows = await this.prisma.user.findMany({
      where: { role: { in: ["ADMIN", "DESIGNER"] }, active: true },
      select: { id: true, name: true, role: true },
      orderBy: { name: "asc" },
    });
    return rows;
  }

  @Get(":id")
  async one(@Ctx() ctx: AuthContext, @Param("id") id: string) {
    const l = await this.load(ctx, id);
    return studioDto(l, l.author, true);
  }

  /* ---------- creating, saving, deleting ---------- */

  @Post()
  async create(@Ctx() ctx: AuthContext, @Req() req: FastifyRequest, @ClientIp() ip: string) {
    const d = parse(createSchema, req.body);
    const product = await this.prisma.product.findUnique({ where: { id: d.productId } });
    if (!product) throw new BadRequestException({ statusCode: 400, message: "Choose a card.", fields: { productId: "Choose a card." } });

    let authorId = ctx.user.id;
    if (d.authorId && this.isManager(ctx)) {
      const author = await this.prisma.user.findFirst({
        where: { id: d.authorId, role: { in: ["ADMIN", "DESIGNER"] }, active: true },
      });
      if (!author) {
        throw new BadRequestException({ statusCode: 400, message: "Design author not found or inactive.", fields: { authorId: "Invalid designer." } });
      }
      authorId = author.id;
    }

    const l = await this.prisma.layout.create({
      data: { productId: product.id, name: d.name, category: d.category || null, description: d.description || null, authorId },
      include: { author: { select: { id: true, name: true } } },
    });
    await this.audit.log(ctx, "layout.create", "Layout", l.id, { productId: product.id, authorId }, ip);
    return studioDto(l, l.author, true);
  }

  /** Saves the canvas: its contents per panel, plus the editable areas drawn from it. */
  @Put(":id/design")
  async saveDesign(@Ctx() ctx: AuthContext, @Param("id") id: string, @Req() req: FastifyRequest, @ClientIp() ip: string) {
    const l = await this.load(ctx, id);
    this.assertCanEdit(ctx, l);
    const d = parse(designSchema, req.body);

    for (const panelId of [...Object.keys(d.document), ...Object.keys(d.regions)]) {
      if (!l.product.panels.includes(panelId)) {
        throw new BadRequestException({ statusCode: 400, message: `"${panelId}" is not a panel of this card.`, fields: { document: "Unknown panel." } });
      }
    }
    for (const regions of Object.values(d.regions)) {
      const ids = new Set<string>();
      for (const r of regions) {
        if (ids.has(r.id)) throw new BadRequestException({ statusCode: 400, message: "Editable areas need unique ids within a panel.", fields: { regions: "Duplicate id." } });
        ids.add(r.id);
      }
    }

    // A design made before the studio existed has finished backgrounds but no canvas contents. The first time it is
    // saved here, keep that background as the artwork underneath, so reopening the design does not lose it.
    const previous = l.document as Record<string, unknown>;
    const backgrounds = l.backgroundFiles as Record<string, string>;
    const artFiles = { ...(l.artFiles as Record<string, string>) };
    for (const panelId of Object.keys(d.document)) {
      if (!previous[panelId] && backgrounds[panelId] && !artFiles[panelId]) {
        const key = `layouts/${id}/art-${panelId}.png`;
        await this.storage.put(key, await this.storage.get(backgrounds[panelId]), "image/png");
        artFiles[panelId] = key;
      }
    }

    let authorId = l.authorId;
    if (d.authorId && d.authorId !== l.authorId && this.isManager(ctx)) {
      const author = await this.prisma.user.findFirst({
        where: { id: d.authorId, role: { in: ["ADMIN", "DESIGNER"] }, active: true },
      });
      if (!author) {
        throw new BadRequestException({ statusCode: 400, message: "Design author not found or inactive.", fields: { authorId: "Invalid designer." } });
      }
      authorId = author.id;
    }

    const saved = await this.prisma.layout.update({
      where: { id },
      data: {
        name: d.name,
        category: d.category ?? null,
        description: d.description ?? null,
        authorId,
        document: d.document as never,
        regions: d.regions as never,
        artFiles,
      },
      include: { author: { select: { id: true, name: true } } },
    });
    await this.audit.log(ctx, "layout.save", "Layout", id, { authorId }, ip);
    return studioDto(saved, saved.author);
  }

  @Delete(":id")
  @HttpCode(200)
  async remove(@Ctx() ctx: AuthContext, @Param("id") id: string, @ClientIp() ip: string) {
    const l = await this.load(ctx, id); // 404 for designs that are not yours (unless admin)
    // A designer can throw away their own unfinished work, and nothing else. Live or archived templates are archived, never deleted.
    if (!this.isManager(ctx) && l.status !== "DRAFT" && l.status !== "CHANGES_REQUESTED") {
      throw new ForbiddenException("You can only delete your own drafts.");
    }
    if (l.status === "PUBLISHED") throw new ConflictException("This template is live. Take it offline first.");
    const used = await this.prisma.design.count({ where: { layoutId: id } });
    if (used > 0) throw new ConflictException("Customers have used this template, so it cannot be deleted. Archive it instead.");
    await this.prisma.layout.delete({ where: { id } }).catch(() => {
      throw new NotFoundException();
    });
    await this.audit.log(ctx, "layout.delete", "Layout", id, undefined, ip);
    return { ok: true };
  }

  /** Copies a design into a fresh draft owned by the caller, so a live design can be improved without touching it. */
  @Post(":id/duplicate")
  @HttpCode(201)
  async duplicate(@Ctx() ctx: AuthContext, @Param("id") id: string, @ClientIp() ip: string) {
    const src = await this.load(ctx, id);
    const copy = await this.prisma.layout.create({
      data: {
        productId: src.productId,
        authorId: ctx.user.id,
        name: `Copy of ${src.name}`.slice(0, 80),
        document: src.document as never,
        regions: src.regions as never,
      },
    });

    // Copy the stored images so the two designs never share (or lose) files.
    const copyFiles = async (files: Record<string, string>, to: (panelId: string) => string) => {
      const out: Record<string, string> = {};
      for (const [panelId, key] of Object.entries(files)) {
        const dest = to(panelId);
        await this.storage.put(dest, await this.storage.get(key), "image/png");
        out[panelId] = dest;
      }
      return out;
    };
    const backgroundFiles = await copyFiles(src.backgroundFiles as Record<string, string>, (p) => `layouts/${copy.id}/${p}.png`);
    const artFiles = await copyFiles(src.artFiles as Record<string, string>, (p) => `layouts/${copy.id}/art-${p}.png`);

    // Photos placed on the canvas live at layouts/<id>/assets/<name>.png and are referenced by URL inside the
    // document, so rewrite those URLs to point at copies.
    let documentText = JSON.stringify(src.document);
    const names = new Set([...documentText.matchAll(new RegExp(`/layouts/${src.id}/assets/([0-9a-f-]{36})`, "gi"))].map((m) => m[1]!));
    for (const name of names) {
      const fresh = randomUUID();
      await this.storage.put(`layouts/${copy.id}/assets/${fresh}.png`, await this.storage.get(`layouts/${src.id}/assets/${name}.png`), "image/png");
      documentText = documentText.split(`/layouts/${src.id}/assets/${name}`).join(`/layouts/${copy.id}/assets/${fresh}`);
    }

    const done = await this.prisma.layout.update({
      where: { id: copy.id },
      data: { backgroundFiles, artFiles, document: JSON.parse(documentText) as never },
      include: { author: { select: { id: true, name: true } } },
    });
    await this.audit.log(ctx, "layout.duplicate", "Layout", copy.id, { from: src.id }, ip);
    return studioDto(done, done.author, true);
  }

  /* ---------- the template lifecycle ---------- */

  /** Send a finished draft to the admin. Every panel needs its finished background, which saving produces. */
  @Post(":id/submit")
  @HttpCode(200)
  async submit(@Ctx() ctx: AuthContext, @Param("id") id: string, @ClientIp() ip: string) {
    const l = await this.load(ctx, id);
    if (l.authorId !== ctx.user.id && !this.isManager(ctx)) throw new ForbiddenException("You can only submit your own templates.");
    if (l.status !== "DRAFT" && l.status !== "CHANGES_REQUESTED") throw new BadRequestException("Only a draft, or a template with changes requested, can be submitted.");
    this.expectAllBackgrounds(l);
    // A resubmission after changes is a new version.
    const version = l.status === "CHANGES_REQUESTED" ? l.version + 1 : l.version;
    const saved = await this.saveStatus(id, { status: "SUBMITTED", version, submittedAt: new Date(), reviewNote: null });
    await this.audit.log(ctx, "template.submit", "Layout", id, { version }, ip);
    return studioDto(saved, saved.author);
  }

  /** Take a submission back to keep working on it. */
  @Post(":id/withdraw")
  @HttpCode(200)
  async withdraw(@Ctx() ctx: AuthContext, @Param("id") id: string, @ClientIp() ip: string) {
    const l = await this.load(ctx, id);
    if (l.authorId !== ctx.user.id && !this.isManager(ctx)) throw new ForbiddenException("You can only withdraw your own templates.");
    if (l.status !== "SUBMITTED") throw new BadRequestException("Only a template waiting for review can be withdrawn.");
    const saved = await this.saveStatus(id, { status: "DRAFT" });
    await this.audit.log(ctx, "template.withdraw", "Layout", id, undefined, ip);
    return studioDto(saved, saved.author);
  }

  /** The admin approves, asks for changes, or rejects. A note is required unless approving. */
  @Post(":id/review")
  @HttpCode(200)
  @Auth({ audience: "staff", roles: ["ADMIN"] })
  async review(@Ctx() ctx: AuthContext, @Param("id") id: string, @Req() req: FastifyRequest, @ClientIp() ip: string) {
    const l = await this.load(ctx, id);
    if (l.status !== "SUBMITTED") throw new BadRequestException("Only a template waiting for review can be reviewed.");
    const d = parse(reviewSchema, req.body);
    if (d.decision !== "approve" && !d.note) {
      const message = d.decision === "reject" ? "Say why it is rejected." : "Tell the designer what to change.";
      throw new BadRequestException({ statusCode: 400, message, fields: { note: message } });
    }
    const status = d.decision === "approve" ? "APPROVED" : d.decision === "reject" ? "REJECTED" : "CHANGES_REQUESTED";
    const saved = await this.saveStatus(id, { status, reviewerId: ctx.user.id, reviewNote: d.note ?? null, decidedAt: new Date() });
    await this.audit.log(ctx, `template.${d.decision}`, "Layout", id, { version: l.version }, ip);
    return studioDto(saved, saved.author);
  }

  /** The admin sets the selling price per card, per market. Approving does not price it. */
  @Put(":id/price")
  @Auth({ audience: "staff", roles: ["ADMIN"] })
  async setPrice(@Ctx() ctx: AuthContext, @Param("id") id: string, @Req() req: FastifyRequest, @ClientIp() ip: string) {
    const l = await this.load(ctx, id);
    if (!["APPROVED", "PUBLISHED", "UNPUBLISHED"].includes(l.status)) throw new BadRequestException("Approve the template before pricing it.");
    const d = parse(priceSchema, req.body);
    const price = { US: { amount: d.US.amount, currency: "USD" } };
    const saved = await this.saveStatus(id, { price });
    await this.audit.log(ctx, "template.price", "Layout", id, { from: l.price ?? null, to: price }, ip);
    return studioDto(saved, saved.author);
  }

  /** Make an approved (or previously live) template available to customers. It needs a price. */
  @Post(":id/publish")
  @HttpCode(200)
  @Auth({ audience: "staff", roles: ["ADMIN"] })
  async publish(@Ctx() ctx: AuthContext, @Param("id") id: string, @ClientIp() ip: string) {
    const l = await this.load(ctx, id);
    if (l.status !== "APPROVED" && l.status !== "UNPUBLISHED") {
      throw new BadRequestException(l.status === "PUBLISHED" ? "This template is already live." : "Only an approved template can be published.");
    }
    const price = l.price as { US?: { amount?: number; currency?: string } } | null;
    if (!price?.US?.amount || price.US.amount <= 0 || (price.US.currency && price.US.currency !== "USD")) {
      throw new BadRequestException({ statusCode: 400, message: "Set a valid USD price before publishing.", fields: { price: "Set the USD price first." } });
    }
    this.expectAllBackgrounds(l);
    const saved = await this.saveStatus(id, { status: "PUBLISHED", enabled: true, publishedAt: new Date() });
    await this.audit.log(ctx, "template.publish", "Layout", id, { version: l.version }, ip);
    return studioDto(saved, saved.author);
  }

  /** Take a live template off the storefront at once. Cards customers already ordered are unaffected. */
  @Post(":id/unpublish")
  @HttpCode(200)
  @Auth({ audience: "staff", roles: ["ADMIN"] })
  async unpublish(@Ctx() ctx: AuthContext, @Param("id") id: string, @ClientIp() ip: string) {
    const l = await this.load(ctx, id);
    if (l.status !== "PUBLISHED") throw new BadRequestException("This template is not live.");
    const saved = await this.saveStatus(id, { status: "UNPUBLISHED", enabled: false });
    await this.audit.log(ctx, "template.unpublish", "Layout", id, undefined, ip);
    return studioDto(saved, saved.author);
  }

  /** Retire a template that is no longer wanted without losing what orders refer to. Take it offline first. */
  @Post(":id/archive")
  @HttpCode(200)
  @Auth({ audience: "staff", roles: ["ADMIN"] })
  async archive(@Ctx() ctx: AuthContext, @Param("id") id: string, @ClientIp() ip: string) {
    const l = await this.load(ctx, id);
    if (l.status === "PUBLISHED") throw new BadRequestException("Take this template offline before archiving it.");
    if (l.status === "ARCHIVED") throw new BadRequestException("This template is already archived.");
    const saved = await this.saveStatus(id, { status: "ARCHIVED", enabled: false });
    await this.audit.log(ctx, "template.archive", "Layout", id, undefined, ip);
    return studioDto(saved, saved.author);
  }

  /* ---------- files ---------- */

  /**
   * Uploads the finished background for one panel (multipart field "file"; image or single-page PDF).
   * The studio sends the rendered canvas here every time it saves.
   */
  @Put(":id/background/:panelId")
  @HttpCode(200)
  async uploadPanelBackground(
    @Ctx() ctx: AuthContext,
    @Param("id") id: string,
    @Param("panelId") panelId: string,
    @Req() req: FastifyRequest,
    @ClientIp() ip: string,
  ) {
    const layout = await this.load(ctx, id);
    this.assertCanEdit(ctx, layout);
    if (!layout.product.panels.includes(panelId)) throw new BadRequestException("Unknown panel.");
    const png = await this.onePanel(layout.product, await this.readMultipartFile(req));

    const key = `layouts/${layout.id}/${panelId}.png`;
    await this.storage.put(key, png, "image/png");
    try {
      const thumb = await sharp(png, { limitInputPixels: 120_000_000 })
        .resize({ width: 480 })
        .jpeg({ quality: 85 })
        .toBuffer();
      await this.storage.put(`layouts/${layout.id}/${panelId}-preview-480.jpg`, thumb, "image/jpeg");
    } catch {
      // Non-fatal if thumbnail generation fails at upload; preview endpoint will generate on-demand
    }
    const files = { ...(layout.backgroundFiles as Record<string, string>), [panelId]: key };
    await this.prisma.layout.update({ where: { id }, data: { backgroundFiles: files } });
    await this.audit.log(ctx, "layout.background_upload", "Layout", id, { panelId }, ip);
    return { ok: true, uploaded: Object.keys(files).length, total: layout.product.panels.length };
  }

  /** Convenience: one multi-page PDF, page N fills Product.panels[N-1] in order. */
  @Post(":id/background-pdf")
  @HttpCode(200)
  async uploadPdfForAllPanels(@Ctx() ctx: AuthContext, @Param("id") id: string, @Req() req: FastifyRequest, @ClientIp() ip: string) {
    const layout = await this.load(ctx, id);
    this.assertCanEdit(ctx, layout);
    const pages = await this.rasterize(layout.product, await this.readMultipartFile(req));
    if (pages.length !== layout.product.panels.length) {
      throw new BadRequestException(
        `This card has ${layout.product.panels.length} panel(s) (${layout.product.panels.join(", ")}), but the PDF has ${pages.length} page(s). Upload a PDF with one page per panel, in order, or upload each panel separately.`,
      );
    }

    const files = { ...(layout.backgroundFiles as Record<string, string>) };
    const order = this.pdfPanelOrder(layout.product.panels);
    for (let i = 0; i < pages.length; i++) {
      const panelId = order[i]!;
      const key = `layouts/${layout.id}/${panelId}.png`;
      await this.storage.put(key, pages[i]!, "image/png");
      try {
        const thumb = await sharp(pages[i]!, { limitInputPixels: 120_000_000 })
          .resize({ width: 480 })
          .jpeg({ quality: 85 })
          .toBuffer();
        await this.storage.put(`layouts/${layout.id}/${panelId}-preview-480.jpg`, thumb, "image/jpeg");
      } catch {
        // Non-fatal if thumbnail generation fails at upload; preview endpoint will generate on-demand
      }
      files[panelId] = key;
    }
    await this.prisma.layout.update({ where: { id }, data: { backgroundFiles: files } });
    await this.audit.log(ctx, "layout.background_upload_pdf", "Layout", id, { pages: pages.length }, ip);
    return { ok: true, uploaded: Object.keys(files).length, total: layout.product.panels.length };
  }

  /** Artwork under one panel's canvas: a JPG, PNG or single-page PDF. The designer can draw over it. */
  @Put(":id/art/:panelId")
  @HttpCode(200)
  async uploadArt(
    @Ctx() ctx: AuthContext,
    @Param("id") id: string,
    @Param("panelId") panelId: string,
    @Req() req: FastifyRequest,
    @ClientIp() ip: string,
  ) {
    const layout = await this.load(ctx, id);
    this.assertCanEdit(ctx, layout);
    if (!layout.product.panels.includes(panelId)) throw new BadRequestException("Unknown panel.");
    const png = await this.onePanel(layout.product, await this.readMultipartFile(req));

    const key = `layouts/${layout.id}/art-${panelId}.png`;
    await this.storage.put(key, png, "image/png");
    const files = { ...(layout.artFiles as Record<string, string>), [panelId]: key };
    await this.prisma.layout.update({ where: { id }, data: { artFiles: files } });
    await this.audit.log(ctx, "layout.art_upload", "Layout", id, { panelId }, ip);
    return { ok: true, panelId };
  }

  /** A PDF with one page per panel fills every panel's artwork at once. Fewer pages fill the first panels. */
  @Post(":id/art-pdf")
  @HttpCode(200)
  async uploadArtPdf(@Ctx() ctx: AuthContext, @Param("id") id: string, @Req() req: FastifyRequest, @ClientIp() ip: string) {
    const layout = await this.load(ctx, id);
    this.assertCanEdit(ctx, layout);
    const pages = await this.rasterize(layout.product, await this.readMultipartFile(req));
    if (pages.length > layout.product.panels.length) {
      throw new BadRequestException(`This card has ${layout.product.panels.length} panel(s) but the PDF has ${pages.length} pages.`);
    }
    const files = { ...(layout.artFiles as Record<string, string>) };
    const filled: string[] = [];
    const order = this.pdfPanelOrder(layout.product.panels);
    for (let i = 0; i < pages.length; i++) {
      const panelId = order[i]!;
      const key = `layouts/${layout.id}/art-${panelId}.png`;
      await this.storage.put(key, pages[i]!, "image/png");
      files[panelId] = key;
      filled.push(panelId);
    }
    await this.prisma.layout.update({ where: { id }, data: { artFiles: files } });
    await this.audit.log(ctx, "layout.art_upload_pdf", "Layout", id, { pages: pages.length }, ip);
    return { ok: true, panels: filled };
  }

  /** Remove a panel's uploaded artwork. */
  @Delete(":id/art/:panelId")
  @HttpCode(200)
  async removeArt(@Ctx() ctx: AuthContext, @Param("id") id: string, @Param("panelId") panelId: string, @ClientIp() ip: string) {
    const layout = await this.load(ctx, id);
    this.assertCanEdit(ctx, layout);
    const files = { ...(layout.artFiles as Record<string, string>) };
    delete files[panelId];
    await this.prisma.layout.update({ where: { id }, data: { artFiles: files } });
    await this.audit.log(ctx, "layout.art_remove", "Layout", id, { panelId }, ip);
    return { ok: true };
  }

  /** A photo placed on the canvas (JPG or PNG). Returns its id; the canvas loads it from /layouts/:id/assets/:name. */
  @Post(":id/assets")
  @HttpCode(201)
  async uploadAsset(@Ctx() ctx: AuthContext, @Param("id") id: string, @Req() req: FastifyRequest, @ClientIp() ip: string) {
    const layout = await this.load(ctx, id);
    this.assertCanEdit(ctx, layout);
    const buf = await this.readMultipartFile(req);
    let png: Buffer;
    try {
      const meta = await sharp(buf, { limitInputPixels: 120_000_000 }).metadata();
      if (meta.format !== "jpeg" && meta.format !== "png") throw new Error("format");
      png = await sharp(buf, { limitInputPixels: 120_000_000 })
        .rotate() // honour the phone's orientation
        .resize({ width: 2400, height: 2400, fit: "inside", withoutEnlargement: true })
        .png()
        .toBuffer();
    } catch {
      throw new BadRequestException("Please upload a JPG or PNG photo.");
    }
    const name = randomUUID();
    await this.storage.put(`layouts/${id}/assets/${name}.png`, png, "image/png");
    await this.audit.log(ctx, "layout.asset_upload", "Layout", id, undefined, ip);
    return { name };
  }

  /** The "catchy" cover/showcase image shown on storefront listings (JPG or PNG). Replaces any existing cover. */
  @Put(":id/cover")
  @HttpCode(200)
  async uploadCover(@Ctx() ctx: AuthContext, @Param("id") id: string, @Req() req: FastifyRequest, @ClientIp() ip: string) {
    const layout = await this.load(ctx, id);
    this.assertCanEdit(ctx, layout);
    const buf = await this.readMultipartFile(req);
    let jpeg: Buffer;
    try {
      const meta = await sharp(buf, { limitInputPixels: 120_000_000 }).metadata();
      if (meta.format !== "jpeg" && meta.format !== "png") throw new Error("format");
      jpeg = await sharp(buf, { limitInputPixels: 120_000_000 })
        .rotate()
        .resize({ width: 1600, height: 1600, fit: "inside", withoutEnlargement: true })
        .jpeg({ quality: 85 })
        .toBuffer();
    } catch {
      throw new BadRequestException("Please upload a JPG or PNG image.");
    }
    const key = `layouts/${id}/cover.jpg`;
    await this.storage.put(key, jpeg, "image/jpeg");
    try {
      const thumb = await sharp(jpeg, { limitInputPixels: 120_000_000 })
        .resize({ width: 480, height: 480, fit: "inside", withoutEnlargement: true })
        .jpeg({ quality: 82 })
        .toBuffer();
      await this.storage.put(`layouts/${id}/cover-480.jpg`, thumb, "image/jpeg");
    } catch {
      // Non-fatal if thumbnail generation fails at upload; cover endpoint will generate on-demand
    }
    await this.prisma.layout.update({ where: { id }, data: { coverFile: key } });
    await this.audit.log(ctx, "layout.cover_upload", "Layout", id, undefined, ip);
    return { ok: true };
  }

  /** Remove the cover image, falling back to the front-panel preview on listings. */
  @Delete(":id/cover")
  @HttpCode(200)
  async removeCover(@Ctx() ctx: AuthContext, @Param("id") id: string, @ClientIp() ip: string) {
    const layout = await this.load(ctx, id);
    this.assertCanEdit(ctx, layout);
    await this.prisma.layout.update({ where: { id }, data: { coverFile: null } });
    await this.audit.log(ctx, "layout.cover_remove", "Layout", id, undefined, ip);
    return { ok: true };
  }

  /* ---------- helpers ---------- */

  private async rasterize(product: Product, buf: Buffer): Promise<Buffer[]> {
    try {
      return await rasterizeUpload(buf, this.expectedPx(product));
    } catch (e) {
      throw new BadRequestException(e instanceof RasterizeError ? e.message : "That file could not be processed.");
    }
  }

  /**
   * The order a multi-page PDF's pages map to panels: the natural reading order, not storage order.
   * A folded card's panels are stored as [outside-back, front, inside-left, inside-right], but a designer's
   * PDF reads front, inside-left, inside-right, then the outside-back last. Only the card's own panels are
   * returned, in that preference, so page 1 is always the front.
   */
  private pdfPanelOrder(panels: string[]): string[] {
    const preference = ["front", "inside-left", "inside-right", "back", "outside-back"];
    const ordered = preference.filter((p) => panels.includes(p));
    // Any panel not in the preference list (future-proofing) keeps its original position at the end.
    return [...ordered, ...panels.filter((p) => !ordered.includes(p))];
  }

  private async onePanel(product: Product, buf: Buffer): Promise<Buffer> {
    const pages = await this.rasterize(product, buf);
    if (pages.length !== 1) {
      throw new BadRequestException("Upload a single-page file for one panel, or use the multi-page PDF upload to fill every panel at once.");
    }
    return pages[0]!;
  }

  private async readMultipartFile(req: FastifyRequest): Promise<Buffer> {
    const file = await req.file().catch(() => null);
    if (!file) throw new BadRequestException("Choose a file to upload.");
    const buf = await file.toBuffer();
    if (buf.length < 8) throw new BadRequestException("That file is empty.");
    return buf;
  }

  private expectedPx(p: Parameters<typeof panelSizeMm>[0]) {
    const mm = panelSizeMm(p);
    return { w: mmToPx(mm.w), h: mmToPx(mm.h) };
  }
}

export type { Region };
