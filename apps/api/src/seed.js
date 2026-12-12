import { products } from "@magicalmails/configuration";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "./generated/prisma/client.js";
import { hashPassword } from "./auth/password.js";
import { config } from "./config.js";
const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: config.DATABASE_URL }) });
async function main() {
    // Sample catalogue (only creates missing rows; never overwrites what an admin edited).
    let order = 0;
    for (const p of products) {
        await prisma.product.upsert({
            where: { slug: p.slug },
            update: {},
            create: {
                slug: p.slug, name: p.name, blurb: p.blurb,
                flatW: p.flatMm.w, flatH: p.flatMm.h,
                foldedW: p.foldedMm?.w ?? null, foldedH: p.foldedMm?.h ?? null,
                panels: p.panels, bleedMm: p.bleedMm, safeMm: p.safeMm,
                papers: p.papers, finishes: p.finishes, prices: p.prices,
                enabled: p.enabled, disabledReason: p.disabledReason ?? null, sample: true, sortOrder: order++,
            },
        });
    }
    // Materials: one per paper the sample cards use (no surcharge yet; the admin sets it). Never overwrites edits.
    const noFee = { IN: { amount: 0, currency: "INR" }, CA: { amount: 0, currency: "CAD" } };
    const papers = [...new Set(products.flatMap((p) => p.papers))];
    for (const [i, name] of papers.entries()) {
        await prisma.material.upsert({ where: { name }, update: {}, create: { name, surcharge: noFee, sortOrder: i } });
    }
    // The single production-settings row: Premium is off until the admin turns it on.
    await prisma.productionSetting.upsert({ where: { id: "main" }, update: {}, create: { id: "main", premiumFee: noFee } });
    // First admin. Must change the password and set up two-step verification at first sign-in.
    const admin = await prisma.user.findUnique({ where: { email: config.ADMIN_EMAIL } });
    if (!admin) {
        await prisma.user.create({
            data: {
                email: config.ADMIN_EMAIL, name: "Owner", role: "ADMIN",
                passwordHash: await hashPassword(config.ADMIN_PASSWORD), mustChangePassword: true,
            },
        });
        console.log(`Created admin ${config.ADMIN_EMAIL}`);
    }
    // Local-development demo staff account.
    if (config.NODE_ENV !== "production") {
        const staffEmail = "staff@magicalmails.local";
        if (!(await prisma.user.findUnique({ where: { email: staffEmail } }))) {
            await prisma.user.create({
                data: {
                    email: staffEmail, name: "Print Staff", role: "PRODUCTION",
                    passwordHash: await hashPassword("ChangeMe-Staff-2026!"), mustChangePassword: true,
                },
            });
            console.log(`Created demo staff ${staffEmail}`);
        }
    }
    console.log("Seed complete.");
}
main()
    .catch((e) => {
    console.error(e);
    process.exit(1);
})
    .finally(() => prisma.$disconnect());
//# sourceMappingURL=seed.js.map