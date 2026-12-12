var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
var __metadata = (this && this.__metadata) || function (k, v) {
    if (typeof Reflect === "object" && typeof Reflect.metadata === "function") return Reflect.metadata(k, v);
};
var __param = (this && this.__param) || function (paramIndex, decorator) {
    return function (target, key) { decorator(target, key, paramIndex); }
};
import { BadRequestException, ConflictException, Controller, Delete, ForbiddenException, Get, Header, HttpCode, Inject, NotFoundException, Param, Post, Put, Query, Req, Res, } from "@nestjs/common";
import { randomUUID } from "node:crypto";
import sharp from "sharp";
import { z } from "zod";
import { Auth, ClientIp, Ctx } from "../common/auth.decorator.js";
import { AuditService } from "../common/audit.service.js";
import { SessionService } from "../common/session.service.js";
import { StorageService } from "../common/storage.service.js";
import { parse } from "../common/zod.js";
import { layoutDto, panelSizeMm, productDto, studioDto } from "../catalogue/serializers.js";
import { PrismaService } from "../prisma/prisma.service.js";
import { mmToPx } from "../designs/designs.controller.js";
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
});
/** What the studio saves: the canvas contents per panel plus the editable areas derived from them. */
const designSchema = z.object({
    name: z.string().trim().min(2, "Give the design a name.").max(80),
    document: z.record(z.string(), z.object({
        bg: z.string().regex(/^#[0-9a-fA-F]{6}$/, "Use a colour like #FBF7F1."),
        objects: z.array(z.record(z.string(), z.unknown())).max(400, "That panel has too many elements."),
    })),
    regions: z.record(z.string(), z.array(regionSchema)),
});
const reviewSchema = z.object({
    decision: z.enum(["approve", "request_changes", "reject"]),
    note: z.string().trim().max(2000).optional(),
});
const money = z.object({ amount: z.coerce.number().int().min(1, "Enter a price.").max(10_000_00) });
const priceSchema = z.object({ IN: money, CA: money });
const ASSET_NAME = /^[0-9a-f-]{36}$/i;
function quantizeWidth(w, max, defaultW) {
    const num = Math.min(max, Math.max(80, Number(w) || defaultW));
    // Snap to nearest 50px bucket to maximize cache hits and prevent CPU exhaustion via resizing fuzzing
    return Math.round(num / 50) * 50;
}
let LayoutsController = class LayoutsController {
    prisma;
    storage;
    sessions;
    constructor(prisma, storage, sessions) {
        this.prisma = prisma;
        this.storage = storage;
        this.sessions = sessions;
    }
    async isStaffCaller(req) {
        const token = req.cookies?.["pg_staff"];
        if (!token)
            return false;
        const session = await this.sessions.resolve(token, "staff");
        return session !== null;
    }
    /**
     * Public: the live designs a customer can start from. For one card size when `productSlug` is given,
     * otherwise every live design (the "Ready-made designs" page), newest first.
     */
    async list(productSlug) {
        let productId;
        if (productSlug) {
            const product = await this.prisma.product.findUnique({ where: { slug: productSlug } });
            if (!product)
                throw new NotFoundException("Card not found.");
            productId = product.id;
        }
        const rows = await this.prisma.layout.findMany({
            where: { enabled: true, ...(productId ? { productId } : { product: { enabled: true } }) },
            orderBy: productId ? [{ sortOrder: "asc" }, { createdAt: "asc" }] : [{ publishedAt: "desc" }, { createdAt: "desc" }],
            take: 200,
        });
        return rows.map(layoutDto);
    }
    async one(id) {
        const l = await this.prisma.layout.findUnique({ where: { id } });
        if (!l || !l.enabled)
            throw new NotFoundException("Layout not found.");
        return layoutDto(l);
    }
    /** Public preview of a layout's flattened background (so the storefront/studio can show it without auth). */
    async preview(id, panelId, w, res) {
        const l = await this.prisma.layout.findUnique({ where: { id } });
        if (!l)
            throw new NotFoundException();
        const key = l.backgroundFiles[panelId];
        if (!key)
            throw new NotFoundException("No background for that panel yet.");
        const width = Math.min(1600, Math.max(80, Number(w) || 800));
        const buf = await sharp(await this.storage.get(key)).resize({ width }).jpeg({ quality: 85 }).toBuffer();
        return res.header("Content-Type", "image/jpeg").send(buf);
    }
    /**
     * The flattened background at full print resolution (PNG, untouched). The customer editor composes the finished
     * 300 dpi print file on top of this, so a resized preview would print soft. Live designs only.
     */
    async background(id, panelId, res) {
        const l = await this.prisma.layout.findUnique({ where: { id } });
        if (!l || !l.enabled)
            throw new NotFoundException();
        const key = l.backgroundFiles[panelId];
        if (!key)
            throw new NotFoundException("No background for that panel yet.");
        return res.header("Content-Type", "image/png").send(await this.storage.get(key));
    }
    /** The uploaded artwork under a panel's canvas (PNG, so transparency survives). Unguessable id, like the preview. */
    async art(id, panelId, w, res) {
        const l = await this.prisma.layout.findUnique({ where: { id } });
        if (!l)
            throw new NotFoundException();
        const key = l.artFiles[panelId];
        if (!key)
            throw new NotFoundException("No artwork for that panel.");
        const width = Math.min(2400, Math.max(80, Number(w) || 1200));
        const buf = await sharp(await this.storage.get(key)).resize({ width, withoutEnlargement: true }).png().toBuffer();
        return res.header("Content-Type", "image/png").send(buf);
    }
    /** A photo a designer placed on the canvas. Ids are random and never reused, so these can be cached for good. */
    async asset(id, name, res) {
        if (!ASSET_NAME.test(name))
            throw new NotFoundException();
        const exists = await this.prisma.layout.count({ where: { id } });
        if (!exists)
            throw new NotFoundException();
        const buf = await this.storage.get(`layouts/${id}/assets/${name}.png`).catch(() => {
            throw new NotFoundException();
        });
        return res.header("Content-Type", "image/png").send(buf);
    }
};
__decorate([
    Get("layouts"),
    __param(0, Query("productSlug")),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", Promise)
], LayoutsController.prototype, "list", null);
__decorate([
    Get("layouts/:id"),
    __param(0, Param("id")),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", Promise)
], LayoutsController.prototype, "one", null);
__decorate([
    Get("layouts/:id/panels/:panelId/preview"),
    Header("Cache-Control", "public, max-age=300"),
    __param(0, Param("id")),
    __param(1, Param("panelId")),
    __param(2, Query("w")),
    __param(3, Res()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, String, Object, Object]),
    __metadata("design:returntype", Promise)
], LayoutsController.prototype, "preview", null);
__decorate([
    Get("layouts/:id/panels/:panelId/background"),
    Auth({ audience: "any" }) // signed-in people only; the full-size file is never served anonymously
    ,
    Header("Cache-Control", "private, no-store"),
    __param(0, Param("id")),
    __param(1, Param("panelId")),
    __param(2, Res()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, String, Object]),
    __metadata("design:returntype", Promise)
], LayoutsController.prototype, "background", null);
__decorate([
    Get("layouts/:id/panels/:panelId/art"),
    Header("Cache-Control", "public, max-age=300"),
    __param(0, Param("id")),
    __param(1, Param("panelId")),
    __param(2, Query("w")),
    __param(3, Res()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, String, Object, Object]),
    __metadata("design:returntype", Promise)
], LayoutsController.prototype, "art", null);
__decorate([
    Get("layouts/:id/assets/:name"),
    Header("Cache-Control", "public, max-age=31536000, immutable"),
    __param(0, Param("id")),
    __param(1, Param("name")),
    __param(2, Res()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, String, Object]),
    __metadata("design:returntype", Promise)
], LayoutsController.prototype, "asset", null);
LayoutsController = __decorate([
    Controller(),
    __param(0, Inject(PrismaService)),
    __param(1, Inject(StorageService)),
    __param(2, Inject(SessionService)),
    __metadata("design:paramtypes", [PrismaService,
        StorageService,
        SessionService])
], LayoutsController);
export { LayoutsController };
/**
 * The Design studio's API. Designers and admins create and edit designs in the studio and publish them
 * directly (no review step). A designer sees and edits only their own; an admin sees and edits everything.
 * Customers only ever see published designs (through LayoutsController above).
 */
let AdminLayoutsController = class AdminLayoutsController {
    prisma;
    storage;
    audit;
    constructor(prisma, storage, audit) {
        this.prisma = prisma;
        this.storage = storage;
        this.audit = audit;
    }
    /* ---------- who may do what ---------- */
    /** The admin (owner) sees and edits every design, not just their own. */
    isManager(ctx) {
        return ctx.user.role === "ADMIN";
    }
    async load(ctx, id) {
        const l = await this.prisma.layout.findUnique({
            where: { id },
            include: { product: true, author: { select: { id: true, name: true } } },
        });
        // Someone else's design is a 404, so a designer cannot even tell it exists.
        if (!l || (!this.isManager(ctx) && l.authorId !== ctx.user.id))
            throw new NotFoundException();
        return l;
    }
    /**
     * A designer edits only their own template, and only while it is a draft or has changes requested.
     * The admin edits any template that is not waiting for review, live, or archived (take a live one offline first).
     */
    assertCanEdit(ctx, l) {
        if (this.isManager(ctx)) {
            if (l.status === "PUBLISHED")
                throw new ForbiddenException("This template is live. Take it offline before editing it.");
            if (l.status === "SUBMITTED")
                throw new ForbiddenException("This template is waiting for review. Approve it or ask for changes first.");
            if (l.status === "ARCHIVED")
                throw new ForbiddenException("This template is archived. Duplicate it to make a new one.");
            return;
        }
        if (l.authorId !== ctx.user.id)
            throw new ForbiddenException("You can only edit your own templates.");
        if (l.status === "DRAFT" || l.status === "CHANGES_REQUESTED")
            return;
        throw new ForbiddenException(l.status === "SUBMITTED"
            ? "This template is waiting for review. Withdraw it to keep editing."
            : "This template can no longer be edited. Duplicate it to make a new version.");
    }
    async saveStatus(id, data) {
        return this.prisma.layout.update({ where: { id }, data: data, include: { author: { select: { id: true, name: true } } } });
    }
    expectAllBackgrounds(l, field = "backgroundFiles") {
        const files = l.backgroundFiles;
        const missing = l.product.panels.filter((p) => !files[p]);
        if (missing.length) {
            const message = `Save the design first. These panels have no finished background yet: ${missing.join(", ")}.`;
            throw new BadRequestException({ statusCode: 400, message, fields: { [field]: "Every panel needs a finished background first." } });
        }
    }
    /* ---------- reading ---------- */
    async list(ctx, productId, status, mine) {
        const ownOnly = mine === "1" || !this.isManager(ctx);
        const rows = await this.prisma.layout.findMany({
            where: {
                ...(productId ? { productId } : {}),
                ...(status ? { status: status } : {}),
                ...(ownOnly ? { authorId: ctx.user.id } : {}),
            },
            orderBy: [{ updatedAt: "desc" }],
            take: 500,
            include: { author: { select: { id: true, name: true } } },
        });
        return rows.map((l) => studioDto(l, l.author));
    }
    /** The card sizes a design can be made for. Read-only, so designers do not need catalogue permission. */
    async cards() {
        const rows = await this.prisma.product.findMany({ orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }] });
        return rows.map(productDto);
    }
    async one(ctx, id) {
        const l = await this.load(ctx, id);
        return studioDto(l, l.author, true);
    }
    /* ---------- creating, saving, deleting ---------- */
    async create(ctx, req, ip) {
        const d = parse(createSchema, req.body);
        const product = await this.prisma.product.findUnique({ where: { id: d.productId } });
        if (!product)
            throw new BadRequestException({ statusCode: 400, message: "Choose a card.", fields: { productId: "Choose a card." } });
        const l = await this.prisma.layout.create({
            data: { productId: product.id, name: d.name, authorId: ctx.user.id },
            include: { author: { select: { id: true, name: true } } },
        });
        await this.audit.log(ctx, "layout.create", "Layout", l.id, { productId: product.id }, ip);
        return studioDto(l, l.author, true);
    }
    /** Saves the canvas: its contents per panel, plus the editable areas drawn from it. */
    async saveDesign(ctx, id, req, ip) {
        const l = await this.load(ctx, id);
        this.assertCanEdit(ctx, l);
        const d = parse(designSchema, req.body);
        for (const panelId of [...Object.keys(d.document), ...Object.keys(d.regions)]) {
            if (!l.product.panels.includes(panelId)) {
                throw new BadRequestException({ statusCode: 400, message: `"${panelId}" is not a panel of this card.`, fields: { document: "Unknown panel." } });
            }
        }
        for (const regions of Object.values(d.regions)) {
            const ids = new Set();
            for (const r of regions) {
                if (ids.has(r.id))
                    throw new BadRequestException({ statusCode: 400, message: "Editable areas need unique ids within a panel.", fields: { regions: "Duplicate id." } });
                ids.add(r.id);
            }
        }
        // A design made before the studio existed has finished backgrounds but no canvas contents. The first time it is
        // saved here, keep that background as the artwork underneath, so reopening the design does not lose it.
        const previous = l.document;
        const backgrounds = l.backgroundFiles;
        const artFiles = { ...l.artFiles };
        for (const panelId of Object.keys(d.document)) {
            if (!previous[panelId] && backgrounds[panelId] && !artFiles[panelId]) {
                const key = `layouts/${id}/art-${panelId}.png`;
                await this.storage.put(key, await this.storage.get(backgrounds[panelId]), "image/png");
                artFiles[panelId] = key;
            }
        }
        const saved = await this.prisma.layout.update({
            where: { id },
            data: { name: d.name, document: d.document, regions: d.regions, artFiles },
            include: { author: { select: { id: true, name: true } } },
        });
        await this.audit.log(ctx, "layout.save", "Layout", id, undefined, ip);
        return studioDto(saved, saved.author);
    }
    async remove(ctx, id, ip) {
        const l = await this.load(ctx, id); // 404 for designs that are not yours (unless admin)
        // A designer can throw away their own unfinished work, and nothing else. Live or archived templates are archived, never deleted.
        if (!this.isManager(ctx) && l.status !== "DRAFT" && l.status !== "CHANGES_REQUESTED") {
            throw new ForbiddenException("You can only delete your own drafts.");
        }
        if (l.status === "PUBLISHED")
            throw new ConflictException("This template is live. Take it offline first.");
        const used = await this.prisma.design.count({ where: { layoutId: id } });
        if (used > 0)
            throw new ConflictException("Customers have used this template, so it cannot be deleted. Archive it instead.");
        await this.prisma.layout.delete({ where: { id } }).catch(() => {
            throw new NotFoundException();
        });
        await this.audit.log(ctx, "layout.delete", "Layout", id, undefined, ip);
        return { ok: true };
    }
    /** Copies a design into a fresh draft owned by the caller, so a live design can be improved without touching it. */
    async duplicate(ctx, id, ip) {
        const src = await this.load(ctx, id);
        const copy = await this.prisma.layout.create({
            data: {
                productId: src.productId,
                authorId: ctx.user.id,
                name: `Copy of ${src.name}`.slice(0, 80),
                document: src.document,
                regions: src.regions,
            },
        });
        // Copy the stored images so the two designs never share (or lose) files.
        const copyFiles = async (files, to) => {
            const out = {};
            for (const [panelId, key] of Object.entries(files)) {
                const dest = to(panelId);
                await this.storage.put(dest, await this.storage.get(key), "image/png");
                out[panelId] = dest;
            }
            return out;
        };
        const backgroundFiles = await copyFiles(src.backgroundFiles, (p) => `layouts/${copy.id}/${p}.png`);
        const artFiles = await copyFiles(src.artFiles, (p) => `layouts/${copy.id}/art-${p}.png`);
        // Photos placed on the canvas live at layouts/<id>/assets/<name>.png and are referenced by URL inside the
        // document, so rewrite those URLs to point at copies.
        let documentText = JSON.stringify(src.document);
        const names = new Set([...documentText.matchAll(new RegExp(`/layouts/${src.id}/assets/([0-9a-f-]{36})`, "gi"))].map((m) => m[1]));
        for (const name of names) {
            const fresh = randomUUID();
            await this.storage.put(`layouts/${copy.id}/assets/${fresh}.png`, await this.storage.get(`layouts/${src.id}/assets/${name}.png`), "image/png");
            documentText = documentText.split(`/layouts/${src.id}/assets/${name}`).join(`/layouts/${copy.id}/assets/${fresh}`);
        }
        const done = await this.prisma.layout.update({
            where: { id: copy.id },
            data: { backgroundFiles, artFiles, document: JSON.parse(documentText) },
            include: { author: { select: { id: true, name: true } } },
        });
        await this.audit.log(ctx, "layout.duplicate", "Layout", copy.id, { from: src.id }, ip);
        return studioDto(done, done.author, true);
    }
    /* ---------- the template lifecycle ---------- */
    /** Send a finished draft to the admin. Every panel needs its finished background, which saving produces. */
    async submit(ctx, id, ip) {
        const l = await this.load(ctx, id);
        if (l.authorId !== ctx.user.id && !this.isManager(ctx))
            throw new ForbiddenException("You can only submit your own templates.");
        if (l.status !== "DRAFT" && l.status !== "CHANGES_REQUESTED")
            throw new BadRequestException("Only a draft, or a template with changes requested, can be submitted.");
        this.expectAllBackgrounds(l);
        // A resubmission after changes is a new version.
        const version = l.status === "CHANGES_REQUESTED" ? l.version + 1 : l.version;
        const saved = await this.saveStatus(id, { status: "SUBMITTED", version, submittedAt: new Date(), reviewNote: null });
        await this.audit.log(ctx, "template.submit", "Layout", id, { version }, ip);
        return studioDto(saved, saved.author);
    }
    /** Take a submission back to keep working on it. */
    async withdraw(ctx, id, ip) {
        const l = await this.load(ctx, id);
        if (l.authorId !== ctx.user.id && !this.isManager(ctx))
            throw new ForbiddenException("You can only withdraw your own templates.");
        if (l.status !== "SUBMITTED")
            throw new BadRequestException("Only a template waiting for review can be withdrawn.");
        const saved = await this.saveStatus(id, { status: "DRAFT" });
        await this.audit.log(ctx, "template.withdraw", "Layout", id, undefined, ip);
        return studioDto(saved, saved.author);
    }
    /** The admin approves, asks for changes, or rejects. A note is required unless approving. */
    async review(ctx, id, req, ip) {
        const l = await this.load(ctx, id);
        if (l.status !== "SUBMITTED")
            throw new BadRequestException("Only a template waiting for review can be reviewed.");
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
    async setPrice(ctx, id, req, ip) {
        const l = await this.load(ctx, id);
        if (!["APPROVED", "PUBLISHED", "UNPUBLISHED"].includes(l.status))
            throw new BadRequestException("Approve the template before pricing it.");
        const d = parse(priceSchema, req.body);
        const price = { IN: { amount: d.IN.amount, currency: "INR" }, CA: { amount: d.CA.amount, currency: "CAD" } };
        const saved = await this.saveStatus(id, { price });
        await this.audit.log(ctx, "template.price", "Layout", id, { from: l.price ?? null, to: price }, ip);
        return studioDto(saved, saved.author);
    }
    /** Make an approved (or previously live) template available to customers. It needs a price. */
    async publish(ctx, id, ip) {
        const l = await this.load(ctx, id);
        if (l.status !== "APPROVED" && l.status !== "UNPUBLISHED") {
            throw new BadRequestException(l.status === "PUBLISHED" ? "This template is already live." : "Only an approved template can be published.");
        }
        if (!l.price)
            throw new BadRequestException({ statusCode: 400, message: "Set the price before publishing.", fields: { price: "Set the price first." } });
        this.expectAllBackgrounds(l);
        const saved = await this.saveStatus(id, { status: "PUBLISHED", enabled: true, publishedAt: new Date() });
        await this.audit.log(ctx, "template.publish", "Layout", id, { version: l.version }, ip);
        return studioDto(saved, saved.author);
    }
    /** Take a live template off the storefront at once. Cards customers already ordered are unaffected. */
    async unpublish(ctx, id, ip) {
        const l = await this.load(ctx, id);
        if (l.status !== "PUBLISHED")
            throw new BadRequestException("This template is not live.");
        const saved = await this.saveStatus(id, { status: "UNPUBLISHED", enabled: false });
        await this.audit.log(ctx, "template.unpublish", "Layout", id, undefined, ip);
        return studioDto(saved, saved.author);
    }
    /** Retire a template that is no longer wanted without losing what orders refer to. Take it offline first. */
    async archive(ctx, id, ip) {
        const l = await this.load(ctx, id);
        if (l.status === "PUBLISHED")
            throw new BadRequestException("Take this template offline before archiving it.");
        if (l.status === "ARCHIVED")
            throw new BadRequestException("This template is already archived.");
        const saved = await this.saveStatus(id, { status: "ARCHIVED", enabled: false });
        await this.audit.log(ctx, "template.archive", "Layout", id, undefined, ip);
        return studioDto(saved, saved.author);
    }
    /* ---------- files ---------- */
    /**
     * Uploads the finished background for one panel (multipart field "file"; image or single-page PDF).
     * The studio sends the rendered canvas here every time it saves.
     */
    async uploadPanelBackground(ctx, id, panelId, req, ip) {
        const layout = await this.load(ctx, id);
        this.assertCanEdit(ctx, layout);
        if (!layout.product.panels.includes(panelId))
            throw new BadRequestException("Unknown panel.");
        const png = await this.onePanel(layout.product, await this.readMultipartFile(req));
        const key = `layouts/${layout.id}/${panelId}.png`;
        await this.storage.put(key, png, "image/png");
        const files = { ...layout.backgroundFiles, [panelId]: key };
        await this.prisma.layout.update({ where: { id }, data: { backgroundFiles: files } });
        await this.audit.log(ctx, "layout.background_upload", "Layout", id, { panelId }, ip);
        return { ok: true, uploaded: Object.keys(files).length, total: layout.product.panels.length };
    }
    /** Convenience: one multi-page PDF, page N fills Product.panels[N-1] in order. */
    async uploadPdfForAllPanels(ctx, id, req, ip) {
        const layout = await this.load(ctx, id);
        this.assertCanEdit(ctx, layout);
        const pages = await this.rasterize(layout.product, await this.readMultipartFile(req));
        if (pages.length !== layout.product.panels.length) {
            throw new BadRequestException(`This card has ${layout.product.panels.length} panel(s) (${layout.product.panels.join(", ")}), but the PDF has ${pages.length} page(s). Upload a PDF with one page per panel, in order, or upload each panel separately.`);
        }
        const files = { ...layout.backgroundFiles };
        for (let i = 0; i < pages.length; i++) {
            const panelId = layout.product.panels[i];
            const key = `layouts/${layout.id}/${panelId}.png`;
            await this.storage.put(key, pages[i], "image/png");
            files[panelId] = key;
        }
        await this.prisma.layout.update({ where: { id }, data: { backgroundFiles: files } });
        await this.audit.log(ctx, "layout.background_upload_pdf", "Layout", id, { pages: pages.length }, ip);
        return { ok: true, uploaded: Object.keys(files).length, total: layout.product.panels.length };
    }
    /** Artwork under one panel's canvas: a JPG, PNG or single-page PDF. The designer can draw over it. */
    async uploadArt(ctx, id, panelId, req, ip) {
        const layout = await this.load(ctx, id);
        this.assertCanEdit(ctx, layout);
        if (!layout.product.panels.includes(panelId))
            throw new BadRequestException("Unknown panel.");
        const png = await this.onePanel(layout.product, await this.readMultipartFile(req));
        const key = `layouts/${layout.id}/art-${panelId}.png`;
        await this.storage.put(key, png, "image/png");
        const files = { ...layout.artFiles, [panelId]: key };
        await this.prisma.layout.update({ where: { id }, data: { artFiles: files } });
        await this.audit.log(ctx, "layout.art_upload", "Layout", id, { panelId }, ip);
        return { ok: true, panelId };
    }
    /** A PDF with one page per panel fills every panel's artwork at once. Fewer pages fill the first panels. */
    async uploadArtPdf(ctx, id, req, ip) {
        const layout = await this.load(ctx, id);
        this.assertCanEdit(ctx, layout);
        const pages = await this.rasterize(layout.product, await this.readMultipartFile(req));
        if (pages.length > layout.product.panels.length) {
            throw new BadRequestException(`This card has ${layout.product.panels.length} panel(s) but the PDF has ${pages.length} pages.`);
        }
        const files = { ...layout.artFiles };
        const filled = [];
        for (let i = 0; i < pages.length; i++) {
            const panelId = layout.product.panels[i];
            const key = `layouts/${layout.id}/art-${panelId}.png`;
            await this.storage.put(key, pages[i], "image/png");
            files[panelId] = key;
            filled.push(panelId);
        }
        await this.prisma.layout.update({ where: { id }, data: { artFiles: files } });
        await this.audit.log(ctx, "layout.art_upload_pdf", "Layout", id, { pages: pages.length }, ip);
        return { ok: true, panels: filled };
    }
    /** Remove a panel's uploaded artwork. */
    async removeArt(ctx, id, panelId, ip) {
        const layout = await this.load(ctx, id);
        this.assertCanEdit(ctx, layout);
        const files = { ...layout.artFiles };
        delete files[panelId];
        await this.prisma.layout.update({ where: { id }, data: { artFiles: files } });
        await this.audit.log(ctx, "layout.art_remove", "Layout", id, { panelId }, ip);
        return { ok: true };
    }
    /** A photo placed on the canvas (JPG or PNG). Returns its id; the canvas loads it from /layouts/:id/assets/:name. */
    async uploadAsset(ctx, id, req, ip) {
        const layout = await this.load(ctx, id);
        this.assertCanEdit(ctx, layout);
        const buf = await this.readMultipartFile(req);
        let png;
        try {
            const meta = await sharp(buf, { limitInputPixels: 120_000_000 }).metadata();
            if (meta.format !== "jpeg" && meta.format !== "png")
                throw new Error("format");
            png = await sharp(buf, { limitInputPixels: 120_000_000 })
                .rotate() // honour the phone's orientation
                .resize({ width: 2400, height: 2400, fit: "inside", withoutEnlargement: true })
                .png()
                .toBuffer();
        }
        catch {
            throw new BadRequestException("Please upload a JPG or PNG photo.");
        }
        const name = randomUUID();
        await this.storage.put(`layouts/${id}/assets/${name}.png`, png, "image/png");
        await this.audit.log(ctx, "layout.asset_upload", "Layout", id, undefined, ip);
        return { name };
    }
    /* ---------- helpers ---------- */
    async rasterize(product, buf) {
        try {
            return await rasterizeUpload(buf, this.expectedPx(product));
        }
        catch (e) {
            throw new BadRequestException(e instanceof RasterizeError ? e.message : "That file could not be processed.");
        }
    }
    async onePanel(product, buf) {
        const pages = await this.rasterize(product, buf);
        if (pages.length !== 1) {
            throw new BadRequestException("Upload a single-page file for one panel, or use the multi-page PDF upload to fill every panel at once.");
        }
        return pages[0];
    }
    async readMultipartFile(req) {
        const file = await req.file().catch(() => null);
        if (!file)
            throw new BadRequestException("Choose a file to upload.");
        const buf = await file.toBuffer();
        if (buf.length < 8)
            throw new BadRequestException("That file is empty.");
        return buf;
    }
    expectedPx(p) {
        const mm = panelSizeMm(p);
        return { w: mmToPx(mm.w), h: mmToPx(mm.h) };
    }
};
__decorate([
    Get(),
    __param(0, Ctx()),
    __param(1, Query("productId")),
    __param(2, Query("status")),
    __param(3, Query("mine")),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String, String, String]),
    __metadata("design:returntype", Promise)
], AdminLayoutsController.prototype, "list", null);
__decorate([
    Get("cards"),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", []),
    __metadata("design:returntype", Promise)
], AdminLayoutsController.prototype, "cards", null);
__decorate([
    Get(":id"),
    __param(0, Ctx()),
    __param(1, Param("id")),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String]),
    __metadata("design:returntype", Promise)
], AdminLayoutsController.prototype, "one", null);
__decorate([
    Post(),
    __param(0, Ctx()),
    __param(1, Req()),
    __param(2, ClientIp()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, Object, String]),
    __metadata("design:returntype", Promise)
], AdminLayoutsController.prototype, "create", null);
__decorate([
    Put(":id/design"),
    __param(0, Ctx()),
    __param(1, Param("id")),
    __param(2, Req()),
    __param(3, ClientIp()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String, Object, String]),
    __metadata("design:returntype", Promise)
], AdminLayoutsController.prototype, "saveDesign", null);
__decorate([
    Delete(":id"),
    HttpCode(200),
    __param(0, Ctx()),
    __param(1, Param("id")),
    __param(2, ClientIp()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String, String]),
    __metadata("design:returntype", Promise)
], AdminLayoutsController.prototype, "remove", null);
__decorate([
    Post(":id/duplicate"),
    HttpCode(201),
    __param(0, Ctx()),
    __param(1, Param("id")),
    __param(2, ClientIp()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String, String]),
    __metadata("design:returntype", Promise)
], AdminLayoutsController.prototype, "duplicate", null);
__decorate([
    Post(":id/submit"),
    HttpCode(200),
    __param(0, Ctx()),
    __param(1, Param("id")),
    __param(2, ClientIp()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String, String]),
    __metadata("design:returntype", Promise)
], AdminLayoutsController.prototype, "submit", null);
__decorate([
    Post(":id/withdraw"),
    HttpCode(200),
    __param(0, Ctx()),
    __param(1, Param("id")),
    __param(2, ClientIp()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String, String]),
    __metadata("design:returntype", Promise)
], AdminLayoutsController.prototype, "withdraw", null);
__decorate([
    Post(":id/review"),
    HttpCode(200),
    Auth({ audience: "staff", roles: ["ADMIN"] }),
    __param(0, Ctx()),
    __param(1, Param("id")),
    __param(2, Req()),
    __param(3, ClientIp()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String, Object, String]),
    __metadata("design:returntype", Promise)
], AdminLayoutsController.prototype, "review", null);
__decorate([
    Put(":id/price"),
    Auth({ audience: "staff", roles: ["ADMIN"] }),
    __param(0, Ctx()),
    __param(1, Param("id")),
    __param(2, Req()),
    __param(3, ClientIp()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String, Object, String]),
    __metadata("design:returntype", Promise)
], AdminLayoutsController.prototype, "setPrice", null);
__decorate([
    Post(":id/publish"),
    HttpCode(200),
    Auth({ audience: "staff", roles: ["ADMIN"] }),
    __param(0, Ctx()),
    __param(1, Param("id")),
    __param(2, ClientIp()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String, String]),
    __metadata("design:returntype", Promise)
], AdminLayoutsController.prototype, "publish", null);
__decorate([
    Post(":id/unpublish"),
    HttpCode(200),
    Auth({ audience: "staff", roles: ["ADMIN"] }),
    __param(0, Ctx()),
    __param(1, Param("id")),
    __param(2, ClientIp()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String, String]),
    __metadata("design:returntype", Promise)
], AdminLayoutsController.prototype, "unpublish", null);
__decorate([
    Post(":id/archive"),
    HttpCode(200),
    Auth({ audience: "staff", roles: ["ADMIN"] }),
    __param(0, Ctx()),
    __param(1, Param("id")),
    __param(2, ClientIp()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String, String]),
    __metadata("design:returntype", Promise)
], AdminLayoutsController.prototype, "archive", null);
__decorate([
    Put(":id/background/:panelId"),
    HttpCode(200),
    __param(0, Ctx()),
    __param(1, Param("id")),
    __param(2, Param("panelId")),
    __param(3, Req()),
    __param(4, ClientIp()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String, String, Object, String]),
    __metadata("design:returntype", Promise)
], AdminLayoutsController.prototype, "uploadPanelBackground", null);
__decorate([
    Post(":id/background-pdf"),
    HttpCode(200),
    __param(0, Ctx()),
    __param(1, Param("id")),
    __param(2, Req()),
    __param(3, ClientIp()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String, Object, String]),
    __metadata("design:returntype", Promise)
], AdminLayoutsController.prototype, "uploadPdfForAllPanels", null);
__decorate([
    Put(":id/art/:panelId"),
    HttpCode(200),
    __param(0, Ctx()),
    __param(1, Param("id")),
    __param(2, Param("panelId")),
    __param(3, Req()),
    __param(4, ClientIp()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String, String, Object, String]),
    __metadata("design:returntype", Promise)
], AdminLayoutsController.prototype, "uploadArt", null);
__decorate([
    Post(":id/art-pdf"),
    HttpCode(200),
    __param(0, Ctx()),
    __param(1, Param("id")),
    __param(2, Req()),
    __param(3, ClientIp()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String, Object, String]),
    __metadata("design:returntype", Promise)
], AdminLayoutsController.prototype, "uploadArtPdf", null);
__decorate([
    Delete(":id/art/:panelId"),
    HttpCode(200),
    __param(0, Ctx()),
    __param(1, Param("id")),
    __param(2, Param("panelId")),
    __param(3, ClientIp()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String, String, String]),
    __metadata("design:returntype", Promise)
], AdminLayoutsController.prototype, "removeArt", null);
__decorate([
    Post(":id/assets"),
    HttpCode(201),
    __param(0, Ctx()),
    __param(1, Param("id")),
    __param(2, Req()),
    __param(3, ClientIp()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String, Object, String]),
    __metadata("design:returntype", Promise)
], AdminLayoutsController.prototype, "uploadAsset", null);
AdminLayoutsController = __decorate([
    Controller("admin/layouts"),
    Auth({ audience: "staff", roles: ["DESIGNER"] }),
    __param(0, Inject(PrismaService)),
    __param(1, Inject(StorageService)),
    __param(2, Inject(AuditService)),
    __metadata("design:paramtypes", [PrismaService,
        StorageService,
        AuditService])
], AdminLayoutsController);
export { AdminLayoutsController };
//# sourceMappingURL=layouts.controller.js.map