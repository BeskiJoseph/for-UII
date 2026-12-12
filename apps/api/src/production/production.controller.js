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
import { BadRequestException, Body, ConflictException, Controller, ForbiddenException, Get, HttpCode, Inject, NotFoundException, Param, Post, Query, Res, } from "@nestjs/common";
import PDFDocument from "pdfkit";
import { z } from "zod";
import { Auth, ClientIp, Ctx } from "../common/auth.decorator.js";
import { AuditService } from "../common/audit.service.js";
import { StorageService } from "../common/storage.service.js";
import { parse } from "../common/zod.js";
import { orderNumber } from "../commerce/orders.controller.js";
import { PrismaService } from "../prisma/prisma.service.js";
const MM_TO_PT = 72 / 25.4;
const FLOW = {
    QUEUED: ["PRINTING", "CANCELLED"],
    PRINTING: ["QC_CHECK", "ON_HOLD", "QUEUED"],
    ON_HOLD: ["QUEUED", "CANCELLED"],
    PRINTED: ["QC_CHECK", "PRINTING"], // older jobs only; new work goes straight to quality check
    QC_CHECK: ["PACKED", "PRINTING"],
    PACKED: ["SHIPPED", "QC_CHECK"],
    SHIPPED: [],
    CANCELLED: [],
};
const transitionSchema = z.object({
    to: z.enum(["PRINTING", "QC_CHECK", "PACKED", "ON_HOLD", "QUEUED", "SHIPPED", "CANCELLED"]),
    holdReason: z.string().trim().min(3, "Say why it is on hold.").max(300).optional(),
    carrier: z.string().trim().min(2).max(60).optional(),
    trackingNo: z.string().trim().min(3).max(60).optional(),
});
const defectSchema = z.object({
    reason: z.string().trim().min(3, "Say what went wrong.").max(120),
    note: z.string().trim().max(500).optional(),
});
/** Jobs that still need work. */
const ACTIVE = ["QUEUED", "PRINTING", "ON_HOLD", "PRINTED", "QC_CHECK", "PACKED"];
const assignSchema = z.object({ assigneeId: z.string().uuid().nullable() });
/** Print queue. Production and Admin see it; only the Admin assigns, reassigns and cancels jobs. */
let ProductionController = class ProductionController {
    prisma;
    storage;
    audit;
    constructor(prisma, storage, audit) {
        this.prisma = prisma;
        this.storage = storage;
        this.audit = audit;
    }
    async list(status, tier) {
        const where = {
            ...(status && status in FLOW ? { status: status } : { status: { in: ACTIVE } }),
            ...(tier === "GENERAL" || tier === "PREMIUM" ? { tier: tier } : {}),
        };
        const jobs = await this.prisma.productionJob.findMany({
            where,
            // Oldest promise first, so the most urgent work is always at the top of each queue.
            orderBy: [{ dueAt: "asc" }, { createdAt: "asc" }],
            take: 200,
            include: { assignee: { select: { id: true, name: true } }, orderItem: { include: { order: true } } },
        });
        return jobs.map((j) => this.summary(j));
    }
    /** Who a job can be assigned to: active Printing & Production staff, with how many open jobs each already has. */
    async assignees() {
        const people = await this.prisma.user.findMany({
            where: { role: "PRODUCTION", active: true },
            select: { id: true, name: true },
            orderBy: { name: "asc" },
        });
        const open = await this.prisma.productionJob.groupBy({
            by: ["assigneeId"],
            where: { assigneeId: { in: people.map((p) => p.id) }, status: { in: ACTIVE } },
            _count: true,
        });
        const counts = new Map(open.map((o) => [o.assigneeId, o._count]));
        return people.map((p) => ({ id: p.id, name: p.name, openJobs: counts.get(p.id) ?? 0 }));
    }
    async one(id) {
        const j = await this.load(id);
        const snap = j.orderItem.productSnapshot;
        const addr = j.orderItem.order.address;
        return {
            ...this.summary(j),
            designId: j.orderItem.designId,
            panels: snap.panels,
            sizeMm: { flat: snap.flatMm, folded: snap.foldedMm, bleed: snap.bleedMm },
            holdReason: j.holdReason,
            carrier: j.carrier,
            trackingNo: j.trackingNo,
            shipTo: addr, // staff need the address to post the card; contact email is not shared with staff
            allowed: FLOW[j.status],
            canReportDefect: ["PRINTING", "QC_CHECK", "PACKED"].includes(j.status),
            defects: j.defects.map((d) => ({ id: d.id, attempt: d.attempt, reason: d.reason, note: d.note, createdAt: d.createdAt })),
        };
    }
    async transition(ctx, id, body, ip) {
        const dto = parse(transitionSchema, body);
        const j = await this.load(id);
        // The admin is the supervisor: they may cancel jobs and act on jobs assigned to others.
        const isSupervisor = ctx.user.role === "ADMIN";
        if (!FLOW[j.status].includes(dto.to)) {
            throw new ConflictException(`A job that is ${j.status.toLowerCase().replace("_", " ")} cannot move to ${dto.to.toLowerCase().replace("_", " ")}.`);
        }
        if (dto.to === "CANCELLED" && !isSupervisor)
            throw new ForbiddenException("You do not have permission to cancel a job.");
        if (dto.to === "PRINTING" && j.status === "QUEUED" && !isSupervisor && j.assigneeId && j.assigneeId !== ctx.user.id) {
            throw new ForbiddenException("This job has been assigned to someone else.");
        }
        if (j.status !== "QUEUED" && !isSupervisor && j.assigneeId && j.assigneeId !== ctx.user.id) {
            throw new ForbiddenException("This job is assigned to someone else.");
        }
        if (dto.to === "ON_HOLD" && !dto.holdReason) {
            throw new BadRequestException({ statusCode: 400, message: "Say why it is on hold.", fields: { holdReason: "Say why it is on hold." } });
        }
        if (dto.to === "SHIPPED" && (!dto.carrier || !dto.trackingNo)) {
            throw new BadRequestException({ statusCode: 400, message: "Enter the carrier and tracking number.", fields: { carrier: "Required.", trackingNo: "Required." } });
        }
        const now = new Date();
        await this.prisma.$transaction(async (tx) => {
            // One guarded update: if someone else moved this job a moment ago, nothing changes and we say so.
            const moved = await tx.productionJob.updateMany({
                where: { id, status: j.status },
                data: {
                    status: dto.to,
                    ...(dto.to === "PRINTING" ? { assigneeId: ctx.user.id, startedAt: j.startedAt ?? now, holdReason: null } : {}),
                    ...(dto.to === "QUEUED" ? { assigneeId: null, holdReason: null } : {}),
                    ...(dto.to === "ON_HOLD" ? { holdReason: dto.holdReason } : {}),
                    ...(dto.to === "QC_CHECK" ? { printedAt: now } : {}),
                    ...(dto.to === "PACKED" ? { packedAt: now } : {}),
                    ...(dto.to === "SHIPPED" ? { shippedAt: now, carrier: dto.carrier, trackingNo: dto.trackingNo } : {}),
                },
            });
            if (moved.count === 0)
                throw new ConflictException("Someone else just changed this job. Refresh and try again.");
            const orderId = j.orderItem.orderId;
            if (dto.to === "PRINTING" && j.orderItem.order.status === "PAID") {
                await tx.order.update({ where: { id: orderId }, data: { status: "IN_PRODUCTION" } });
            }
            if (dto.to === "SHIPPED" || dto.to === "CANCELLED") {
                const all = await tx.productionJob.findMany({ where: { orderItem: { orderId } } });
                const open = all.filter((x) => x.status !== "SHIPPED" && x.status !== "CANCELLED");
                if (open.length === 0) {
                    const anyShipped = all.some((x) => x.status === "SHIPPED");
                    await tx.order.update({ where: { id: orderId }, data: { status: anyShipped ? "SHIPPED" : "CANCELLED" } });
                }
            }
        });
        await this.audit.log(ctx, `job.${dto.to.toLowerCase()}`, "ProductionJob", id, { order: orderNumber(j.orderItem.order.number) }, ip);
        return { ok: true };
    }
    /** A printer takes an unassigned job for themselves without starting it yet. */
    async claim(ctx, id, ip) {
        const j = await this.load(id);
        if (j.status !== "QUEUED")
            throw new ConflictException("Only queued jobs can be claimed.");
        if (j.assigneeId && j.assigneeId !== ctx.user.id)
            throw new ConflictException("Someone else already claimed this job.");
        // Atomic: only one person can win a claim.
        const won = await this.prisma.productionJob.updateMany({ where: { id, status: "QUEUED", assigneeId: null }, data: { assigneeId: ctx.user.id } });
        if (won.count === 0 && j.assigneeId !== ctx.user.id)
            throw new ConflictException("Someone else already claimed this job.");
        await this.audit.log(ctx, "job.claim", "ProductionJob", id, { order: orderNumber(j.orderItem.order.number) }, ip);
        return { ok: true };
    }
    /**
     * Quality check failed, or a defect was found later. It is recorded, and the job goes back to the start
     * of the SAME tier queue as a new print run. The customer is not charged again.
     */
    async defect(ctx, id, body, ip) {
        const dto = parse(defectSchema, body);
        const j = await this.load(id);
        if (!["PRINTING", "QC_CHECK", "PACKED"].includes(j.status))
            throw new ConflictException("A defect can only be recorded on a job that is being printed, checked or packed.");
        if (ctx.user.role !== "ADMIN" && j.assigneeId && j.assigneeId !== ctx.user.id)
            throw new ForbiddenException("This job is assigned to someone else.");
        await this.prisma.$transaction(async (tx) => {
            const moved = await tx.productionJob.updateMany({
                where: { id, status: j.status },
                data: { status: "QUEUED", assigneeId: null, attempt: { increment: 1 }, printedAt: null, packedAt: null, holdReason: null },
            });
            if (moved.count === 0)
                throw new ConflictException("Someone else just changed this job. Refresh and try again.");
            await tx.jobDefect.create({ data: { jobId: id, attempt: j.attempt, reason: dto.reason, note: dto.note || null, reportedById: ctx.user.id } });
        });
        await this.audit.log(ctx, "job.defect", "ProductionJob", id, { order: orderNumber(j.orderItem.order.number), reason: dto.reason, tier: j.tier }, ip);
        return { ok: true };
    }
    async assign(ctx, id, body, ip) {
        const { assigneeId } = parse(assignSchema, body);
        await this.load(id);
        if (assigneeId) {
            // Jobs go to Printing & Production staff only.
            const u = await this.prisma.user.findFirst({ where: { id: assigneeId, active: true, role: "PRODUCTION" } });
            if (!u)
                throw new BadRequestException("Choose an active Printing & Production team member.");
        }
        await this.prisma.productionJob.update({ where: { id }, data: { assigneeId } });
        await this.audit.log(ctx, "job.assign", "ProductionJob", id, { assigneeId }, ip);
        return { ok: true };
    }
    /** Print-ready PDF: one page per panel at its trim size plus bleed. */
    async pdf(ctx, id, ip, res) {
        const j = await this.load(id);
        if (j.status === "CANCELLED")
            throw new ConflictException("This job was cancelled.");
        const snap = j.orderItem.productSnapshot;
        const files = (j.orderItem.design.panelFiles ?? {});
        const trimW = snap.foldedMm?.w ?? snap.flatMm.w;
        const w = (trimW + 2 * snap.bleedMm) * MM_TO_PT;
        const h = (snap.flatMm.h + 2 * snap.bleedMm) * MM_TO_PT;
        const doc = new PDFDocument({ autoFirstPage: false, margin: 0, info: { Title: `${orderNumber(j.orderItem.order.number)} – ${snap.name}`, Producer: "Magical Mails" } });
        const chunks = [];
        doc.on("data", (c) => chunks.push(c));
        const done = new Promise((resolve) => doc.on("end", () => resolve(Buffer.concat(chunks))));
        for (const panel of snap.panels) {
            const key = files[panel];
            if (!key)
                throw new ConflictException(`The ${panel} image is missing.`);
            doc.addPage({ size: [w, h], margin: 0 });
            doc.image(await this.storage.get(key), 0, 0, { width: w, height: h });
        }
        doc.end();
        const pdf = await done;
        await this.audit.log(ctx, "printfile.download", "ProductionJob", id, { order: orderNumber(j.orderItem.order.number) }, ip);
        return res
            .header("Content-Type", "application/pdf")
            .header("Content-Disposition", `inline; filename="${orderNumber(j.orderItem.order.number)}.pdf"`)
            .header("Cache-Control", "no-store")
            .send(pdf);
    }
    async load(id) {
        const j = await this.prisma.productionJob.findUnique({
            where: { id },
            include: {
                assignee: { select: { id: true, name: true } },
                orderItem: { include: { order: true, design: true } },
                defects: { orderBy: { createdAt: "desc" } },
            },
        });
        if (!j)
            throw new NotFoundException("Job not found.");
        return j;
    }
    summary(j) {
        const snap = j.orderItem.productSnapshot;
        return {
            id: j.id,
            status: j.status,
            tier: j.tier,
            attempt: j.attempt,
            dueAt: j.dueAt,
            orderNumber: orderNumber(j.orderItem.order.number),
            market: j.orderItem.order.market,
            product: snap.name,
            paper: j.orderItem.paper,
            finish: j.orderItem.finish,
            quantity: j.orderItem.quantity,
            assignee: j.assignee,
            orderedAt: j.orderItem.order.createdAt,
            updatedAt: j.updatedAt,
        };
    }
};
__decorate([
    Get(),
    __param(0, Query("status")),
    __param(1, Query("tier")),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, String]),
    __metadata("design:returntype", Promise)
], ProductionController.prototype, "list", null);
__decorate([
    Get("assignees"),
    Auth({ audience: "staff", roles: ["ADMIN"] }),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", []),
    __metadata("design:returntype", Promise)
], ProductionController.prototype, "assignees", null);
__decorate([
    Get(":id"),
    __param(0, Param("id")),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", Promise)
], ProductionController.prototype, "one", null);
__decorate([
    Post(":id/transition"),
    HttpCode(200),
    __param(0, Ctx()),
    __param(1, Param("id")),
    __param(2, Body()),
    __param(3, ClientIp()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String, Object, String]),
    __metadata("design:returntype", Promise)
], ProductionController.prototype, "transition", null);
__decorate([
    Post(":id/claim"),
    HttpCode(200),
    __param(0, Ctx()),
    __param(1, Param("id")),
    __param(2, ClientIp()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String, String]),
    __metadata("design:returntype", Promise)
], ProductionController.prototype, "claim", null);
__decorate([
    Post(":id/defect"),
    HttpCode(200),
    __param(0, Ctx()),
    __param(1, Param("id")),
    __param(2, Body()),
    __param(3, ClientIp()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String, Object, String]),
    __metadata("design:returntype", Promise)
], ProductionController.prototype, "defect", null);
__decorate([
    Post(":id/assign"),
    HttpCode(200),
    Auth({ audience: "staff", roles: ["ADMIN"] }),
    __param(0, Ctx()),
    __param(1, Param("id")),
    __param(2, Body()),
    __param(3, ClientIp()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String, Object, String]),
    __metadata("design:returntype", Promise)
], ProductionController.prototype, "assign", null);
__decorate([
    Get(":id/print.pdf"),
    __param(0, Ctx()),
    __param(1, Param("id")),
    __param(2, ClientIp()),
    __param(3, Res()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String, String, Object]),
    __metadata("design:returntype", Promise)
], ProductionController.prototype, "pdf", null);
ProductionController = __decorate([
    Controller("staff/jobs"),
    Auth({ audience: "staff", roles: ["PRODUCTION"] }),
    __param(0, Inject(PrismaService)),
    __param(1, Inject(StorageService)),
    __param(2, Inject(AuditService)),
    __metadata("design:paramtypes", [PrismaService,
        StorageService,
        AuditService])
], ProductionController);
export { ProductionController };
//# sourceMappingURL=production.controller.js.map