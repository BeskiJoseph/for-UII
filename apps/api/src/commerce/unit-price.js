import { BadRequestException } from "@nestjs/common";
import { loadProductionSettings } from "../catalogue/config.controller.js";
/** Prices every item and reports, per item, anything that is no longer offered. */
export async function priceItems(prisma, market, items) {
    const [materials, settings] = await Promise.all([
        prisma.material.findMany({ where: { active: true } }),
        loadProductionSettings(prisma),
    ]);
    const surcharge = new Map(materials.map((m) => [m.name, m.surcharge[market]?.amount ?? 0]));
    return items.map((i) => {
        let problem = null;
        if (!i.product.enabled)
            problem = `${i.product.name} is no longer available.`;
        else if (i.design.layout && i.design.layout.status !== "PUBLISHED")
            problem = `The template "${i.design.layout.name}" is no longer available.`;
        else if (!i.product.papers.includes(i.paper) || !surcharge.has(i.paper))
            problem = `${i.paper} paper is no longer offered for ${i.product.name}. Choose another paper.`;
        else if (i.tier === "PREMIUM" && !settings.premiumEnabled)
            problem = "Premium printing is not available right now. Choose General.";
        const layoutPrice = i.design.layout?.price;
        const base = layoutPrice?.[market]?.amount ?? i.product.prices[market].amount;
        const paper = surcharge.get(i.paper) ?? 0;
        const premium = i.tier === "PREMIUM" ? settings.premiumFee[market]?.amount ?? 0 : 0;
        return { base, paper, premium, unit: base + paper + premium, problem };
    });
}
/** Same as priceItems but refuses to continue when any item has a problem (used when adding and at checkout). */
export async function priceItemsStrict(prisma, market, items) {
    const lines = await priceItems(prisma, market, items);
    const bad = lines.find((l) => l.problem);
    if (bad)
        throw new BadRequestException(bad.problem);
    return lines;
}
//# sourceMappingURL=unit-price.js.map