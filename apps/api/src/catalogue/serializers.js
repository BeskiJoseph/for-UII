export function productDto(p) {
    return {
        id: p.id,
        slug: p.slug,
        name: p.name,
        blurb: p.blurb,
        flatMm: { w: p.flatW, h: p.flatH },
        foldedMm: p.foldedW && p.foldedH ? { w: p.foldedW, h: p.foldedH } : null,
        panels: p.panels,
        bleedMm: p.bleedMm,
        safeMm: p.safeMm,
        papers: p.papers,
        finishes: p.finishes,
        prices: p.prices,
        enabled: p.enabled,
        allowDownload: p.allowDownload,
        disabledReason: p.disabledReason ?? undefined,
        sample: p.sample,
    };
}
/** The public shape of a layout, safe to show customers. Internal workflow fields are deliberately absent. */
export function layoutDto(l) {
    return {
        id: l.id,
        productId: l.productId,
        name: l.name,
        backgroundFiles: l.backgroundFiles,
        regions: l.regions,
        /** Selling price per card once the admin has priced it (customers see this). */
        price: (l.price ?? null),
        enabled: l.enabled,
        sortOrder: l.sortOrder,
        sample: l.sample,
    };
}
/** What the studio sees: the public shape plus owner, review status and (optionally) the canvas contents. */
export function studioDto(l, author, withDocument = false) {
    return {
        ...layoutDto(l),
        status: l.status,
        version: l.version,
        reviewNote: l.reviewNote,
        submittedAt: l.submittedAt,
        decidedAt: l.decidedAt,
        author,
        artFiles: l.artFiles,
        ...(withDocument ? { document: l.document } : {}),
        publishedAt: l.publishedAt,
        createdAt: l.createdAt,
        updatedAt: l.updatedAt,
    };
}
/** Print size of one panel including bleed, in millimetres. */
export function panelSizeMm(p) {
    const trimW = p.foldedW ?? p.flatW;
    return { w: trimW + 2 * p.bleedMm, h: p.flatH + 2 * p.bleedMm };
}
//# sourceMappingURL=serializers.js.map