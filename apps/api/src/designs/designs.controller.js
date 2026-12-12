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
var DesignsController_1;
import { BadRequestException, Body, ConflictException, Controller, Delete, ForbiddenException, Get, Header, Inject, InternalServerErrorException, Logger, NotFoundException, Param, Post, Put, Query, Res, } from "@nestjs/common";
import sharp from "sharp";
import { z } from "zod";
import { Auth, Ctx } from "../common/auth.decorator.js";
import { StorageService } from "../common/storage.service.js";
import { parse } from "../common/zod.js";
import { panelSizeMm } from "../catalogue/serializers.js";
import { PrismaService } from "../prisma/prisma.service.js";
const PRINT_DPI = 300;
const MAX_DOC_BYTES = 6 * 1024 * 1024;
const createSchema = z
    .object({
    productSlug: z.string().regex(/^[a-z0-9-]{2,60}$/),
    templateSlug: z.string().regex(/^[a-z0-9-]{1,60}$/).optional(),
    layoutId: z.string().uuid().optional(),
    document: z.record(z.string(), z.unknown()),
})
    .refine((d) => (d.templateSlug ? 1 : 0) + (d.layoutId ? 1 : 0) === 1, {
    message: "A design is either a free design (templateSlug) or based on one admin layout (layoutId), not both.",
});
/** Repeating diagonal text laid over a customer preview so a screenshot is not a usable print file. */
function watermarkSvg(w, h) {
    const step = Math.max(140, Math.round(w / 3.5));
    const size = Math.max(14, Math.round(step / 7));
    const tiles = [];
    for (let y = -h; y < h * 2; y += step) {
        for (let x = -w; x < w * 2; x += step * 1.6) {
            tiles.push(`<text x="${Math.round(x)}" y="${Math.round(y)}" transform="rotate(-30 ${Math.round(x)} ${Math.round(y)})">PREVIEW</text>`);
        }
    }
    return Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}"><g font-family="Arial, sans-serif" font-weight="700" font-size="${size}" fill="#ffffff" fill-opacity="0.55" stroke="#000000" stroke-opacity="0.35" stroke-width="1">${tiles.join("")}</g></svg>`);
}
export const mmToPx = (mm) => Math.round((mm / 25.4) * PRINT_DPI);
let DesignsController = DesignsController_1 = class DesignsController {
    prisma;
    storage;
    logger = new Logger(DesignsController_1.name);
    constructor(prisma, storage) {
        this.prisma = prisma;
        this.storage = storage;
    }
    async create(ctx, body) {
        const dto = parse(createSchema, body);
        if (JSON.stringify(dto.document).length > MAX_DOC_BYTES) {
            throw new BadRequestException("That design is too large to save. Try removing a large photo.");
        }
        const product = await this.prisma.product.findUnique({ where: { slug: dto.productSlug } });
        if (!product || !product.enabled)
            throw new NotFoundException("That card is not available.");
        if (dto.layoutId) {
            const layout = await this.prisma.layout.findFirst({ where: { id: dto.layoutId, productId: product.id, enabled: true } });
            if (!layout)
                throw new NotFoundException("That layout is not available for this card.");
        }
        const design = await this.prisma.design.create({
            data: {
                userId: ctx.user.id,
                productId: product.id,
                templateSlug: dto.templateSlug ?? null,
                layoutId: dto.layoutId ?? null,
                document: dto.document,
            },
        });
        return { id: design.id, panels: product.panels, expectedPx: this.expectedPx(product) };
    }
    /** Uploads the 300 dpi proof/print image for one panel. Raw image/png body. */
    async uploadPanel(ctx, id, panelId, body) {
        const design = await this.prisma.design.findFirst({
            where: { id, userId: ctx.user.id },
            include: { product: true, orderItems: { select: { id: true }, take: 1 } },
        });
        if (!design)
            throw new NotFoundException();
        if (design.orderItems.length)
            throw new ConflictException("This design has already been ordered and cannot change.");
        if (!design.product.panels.includes(panelId))
            throw new BadRequestException("Unknown panel.");
        if (!Buffer.isBuffer(body) || body.length < 100)
            throw new BadRequestException("Send the panel as a PNG image.");
        const expected = this.expectedPx(design.product);
        let meta;
        try {
            meta = await sharp(body, { limitInputPixels: 80_000_000 }).metadata();
        }
        catch {
            throw new BadRequestException("That is not a valid image.");
        }
        if (meta.format !== "png")
            throw new BadRequestException("Panels must be PNG images.");
        const tol = 4;
        if (Math.abs((meta.width ?? 0) - expected.w) > tol || Math.abs((meta.height ?? 0) - expected.h) > tol) {
            throw new BadRequestException(`Panel image must be about ${expected.w} × ${expected.h} px (300 dpi).`);
        }
        const key = `designs/${design.id}/${panelId}.png`;
        await this.storage.put(key, body, "image/png");
        const files = { ...design.panelFiles, [panelId]: key };
        await this.prisma.design.update({ where: { id }, data: { panelFiles: files } });
        return { ok: true, uploaded: Object.keys(files).length, total: design.product.panels.length };
    }
    /** Small preview image. Owner (customer) or signed-in staff/admin. */
    async preview(ctx, id, panelId, w, res) {
        const design = await this.prisma.design.findUnique({ where: { id } });
        if (!design)
            throw new NotFoundException();
        // Staff who review designs or work print jobs may see any proof; otherwise only the owner.
        // Any staff member (admin, designer, production) may see a proof; otherwise only the owner.
        const isStaff = ctx.audience === "staff";
        if (!isStaff && design.userId !== ctx.user.id)
            throw new ForbiddenException();
        const key = design.panelFiles[panelId];
        if (!key)
            throw new NotFoundException("No image for that panel yet.");
        // Customers only ever get a small, watermarked preview. Staff see a clean proof.
        const width = Math.min(isStaff ? 1200 : 900, Math.max(80, Number(w) || 480));
        const resized = await sharp(await this.storage.get(key)).resize({ width }).toBuffer({ resolveWithObject: true });
        let img = sharp(resized.data);
        if (!isStaff)
            img = img.composite([{ input: watermarkSvg(resized.info.width, resized.info.height) }]);
        const buf = await img.jpeg({ quality: 80 }).toBuffer();
        return res.header("Content-Type", "image/jpeg").send(buf);
    }
    /** The full-size file. Only the customer who paid for it may download it; nothing before payment. */
    async download(ctx, id, panelId, res) {
        const design = await this.prisma.design.findFirst({ where: { id, userId: ctx.user.id } });
        if (!design)
            throw new NotFoundException();
        const paid = await this.prisma.orderItem.findMany({
            where: { designId: id, order: { userId: ctx.user.id, status: { in: ["PAID", "IN_PRODUCTION", "SHIPPED"] } } },
            select: { productSnapshot: true },
        });
        if (!paid.length)
            throw new ForbiddenException("You can download your design after your order is paid.");
        // The card type decides, and what it said when the customer bought it is what counts.
        if (!paid.some((i) => i.productSnapshot.allowDownload)) {
            throw new ForbiddenException("Downloads are not available for this card.");
        }
        const key = design.panelFiles[panelId];
        if (!key)
            throw new NotFoundException("No image for that panel.");
        return res
            .header("Content-Type", "image/png")
            .header("Content-Disposition", `attachment; filename="card-${panelId}.png"`)
            .header("Cache-Control", "private, no-store")
            .send(await this.storage.get(key));
    }
    /** Customer's own designs (for "My designs"). */
    async mine(ctx) {
        const rows = await this.prisma.design.findMany({
            where: { userId: ctx.user.id },
            orderBy: { createdAt: "desc" },
            take: 50,
            include: { product: { select: { slug: true, name: true, panels: true } } },
        });
        return rows.map((d) => ({
            id: d.id,
            createdAt: d.createdAt,
            product: d.product,
            templateSlug: d.templateSlug,
            hasProof: Object.keys(d.panelFiles).length === d.product.panels.length,
        }));
    }
    /** Delete an un-ordered design and its uploaded panel assets. */
    async remove(ctx, id) {
        const design = await this.prisma.design.findFirst({
            where: { id, userId: ctx.user.id },
            include: {
                orderItems: { select: { id: true }, take: 1 },
                cartItems: { select: { id: true }, take: 1 },
            },
        });
        if (!design)
            throw new NotFoundException("Design not found.");
        if (design.orderItems.length || design.cartItems.length) {
            throw new ConflictException("Designs currently in a cart or order cannot be deleted.");
        }
        const files = (design.panelFiles ?? {});
        const remainingFiles = { ...files };
        const failedKeys = [];
        for (const [panelId, key] of Object.entries(files)) {
            if (typeof key === "string") {
                try {
                    await this.storage.delete(key);
                    delete remainingFiles[panelId];
                }
                catch (err) {
                    failedKeys.push(key);
                    this.logger.error(`Failed to delete panel asset "${key}" for design "${id}": ${err instanceof Error ? err.message : err}`);
                }
            }
        }
        if (failedKeys.length > 0) {
            // Update design record to only keep un-deleted files so a retry can safely clean them up
            await this.prisma.design.update({
                where: { id },
                data: { panelFiles: remainingFiles },
            });
            throw new InternalServerErrorException({
                statusCode: 500,
                message: `Failed to remove ${failedKeys.length} storage asset(s) for design ${id}. The cleanup can be retried.`,
                failedKeys,
            });
        }
        await this.prisma.design.delete({ where: { id } });
        return { ok: true };
    }
    expectedPx(p) {
        const mm = panelSizeMm(p);
        return { w: mmToPx(mm.w), h: mmToPx(mm.h) };
    }
};
__decorate([
    Post(),
    Auth({ audience: "shop", roles: ["CUSTOMER"] }),
    __param(0, Ctx()),
    __param(1, Body()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, Object]),
    __metadata("design:returntype", Promise)
], DesignsController.prototype, "create", null);
__decorate([
    Put(":id/panels/:panelId"),
    Auth({ audience: "shop", roles: ["CUSTOMER"] }),
    __param(0, Ctx()),
    __param(1, Param("id")),
    __param(2, Param("panelId")),
    __param(3, Body()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String, String, Object]),
    __metadata("design:returntype", Promise)
], DesignsController.prototype, "uploadPanel", null);
__decorate([
    Get(":id/panels/:panelId/preview"),
    Auth({ audience: "any" }),
    Header("Cache-Control", "private, max-age=300"),
    __param(0, Ctx()),
    __param(1, Param("id")),
    __param(2, Param("panelId")),
    __param(3, Query("w")),
    __param(4, Res()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String, String, Object, Object]),
    __metadata("design:returntype", Promise)
], DesignsController.prototype, "preview", null);
__decorate([
    Get(":id/panels/:panelId/download"),
    Auth({ audience: "shop", roles: ["CUSTOMER"] }),
    __param(0, Ctx()),
    __param(1, Param("id")),
    __param(2, Param("panelId")),
    __param(3, Res()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String, String, Object]),
    __metadata("design:returntype", Promise)
], DesignsController.prototype, "download", null);
__decorate([
    Get(),
    Auth({ audience: "shop", roles: ["CUSTOMER"] }),
    __param(0, Ctx()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", Promise)
], DesignsController.prototype, "mine", null);
__decorate([
    Delete(":id"),
    Auth({ audience: "shop", roles: ["CUSTOMER"] }),
    __param(0, Ctx()),
    __param(1, Param("id")),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String]),
    __metadata("design:returntype", Promise)
], DesignsController.prototype, "remove", null);
DesignsController = DesignsController_1 = __decorate([
    Controller("designs"),
    __param(0, Inject(PrismaService)),
    __param(1, Inject(StorageService)),
    __metadata("design:paramtypes", [PrismaService,
        StorageService])
], DesignsController);
export { DesignsController };
//# sourceMappingURL=designs.controller.js.map