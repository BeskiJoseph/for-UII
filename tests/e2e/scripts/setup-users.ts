/**
 * Creates fresh staff accounts for every role (with two-step verification already enabled)
 * and writes their details to .test-users.json for the browser tests.
 * Local development database only.
 */
import { randomUUID } from "node:crypto";
import { writeFileSync } from "node:fs";
import { PrismaPg } from "@prisma/adapter-pg";
import { generateSecret } from "otplib";
import { hashPassword } from "../../../apps/api/src/auth/password.js";
import { encrypt } from "../../../apps/api/src/common/crypto.js";
import { PrismaClient } from "../../../apps/api/src/generated/prisma/client.js";

const DB = process.env.DATABASE_URL ?? "postgresql://magicalmails:magicalmails_dev@localhost:5433/magicalmails";
const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: DB }) });

const run = randomUUID().slice(0, 8);
const password = "Sturdy-Pass-Phrase-77";

const ROLES = [
  "ADMIN", "DESIGNER", "PRODUCTION",
] as const;
type Role = (typeof ROLES)[number];

async function make(role: Role, tag = role.toLowerCase()) {
  const secret = generateSecret();
  const email = `${tag}-${run}@e2e.local`;
  await prisma.user.create({
    data: {
      email, name: `E2E ${tag} ${run}`, role,
      passwordHash: await hashPassword(password), mfaEnabled: true, mfaSecret: encrypt(secret),
    },
  });
  return { email, password, secret };
}

const roles = {} as Record<Role, { email: string; password: string; secret: string }>;
for (const r of ROLES) roles[r] = await make(r);

/** A paid order with one queued print job, created directly so the queue screens have real work to show. */
async function makeQueuedJob(total = 100) {
  const product = await prisma.product.findFirstOrThrow({ where: { enabled: true } });
  const email = `fixture-${run}-${Math.random().toString(36).slice(2, 7)}@e2e.local`;
  const customer = await prisma.user.create({ data: { email, name: "Fixture Customer", passwordHash: "not-a-real-hash" } });
  const design = await prisma.design.create({ data: { userId: customer.id, productId: product.id, templateSlug: "blank", document: {} } });
  const order = await prisma.order.create({
    data: {
      userId: customer.id, status: "PAID", market: "IN", currency: "INR", subtotal: total, shipping: 0, tax: 0, total, email, paidAt: new Date(),
      address: { name: "Fixture", line1: "1 Test Street", city: "Testville", region: "TS", postalCode: "100001", country: "India" },
    },
  });
  // A captured payment, as a real checkout leaves behind (provider "test" = simulated: refunds on it never call Razorpay).
  await prisma.payment.create({ data: { orderId: order.id, provider: "test", providerRef: `fixture_${order.id.slice(0, 8)}`, status: "captured", amount: total, currency: "INR", capturedAt: new Date() } });
  const item = await prisma.orderItem.create({
    data: {
      orderId: order.id, designId: design.id, paper: "300 gsm matte", finish: "Matte", quantity: 1, unitAmount: 100, lineAmount: 100,
      productSnapshot: { name: product.name, panels: product.panels, flatMm: { w: product.flatW, h: product.flatH }, foldedMm: null, bleedMm: product.bleedMm },
    },
  });
  const job = await prisma.productionJob.create({ data: { orderItemId: item.id } });
  // Customer-facing order numbers are the sequence number plus 1000.
  return { id: job.id, digits: String(1000 + order.number) };
}

// A second printer for the workspace tests, so claiming jobs never disturbs the original journey's printer.
const printer2 = await make("PRODUCTION", "printer2");
// An account that only the Team test touches (it resets the password), so no other test ever signs in as it.
await make("PRODUCTION", "resettarget");

// A third printer is the target of the "assign" test, so it never changes what printer2 sees in the claim test.
const printer3 = await make("PRODUCTION", "printer3");
const printer3Row = await prisma.user.findUniqueOrThrow({ where: { email: printer3.email } });
const jobs = {
  assign: await makeQueuedJob(),
  claim: await makeQueuedJob(),
  // An order the customer paid 1,000.00 for (100000 minor units), used by the refund test.
  refund: await makeQueuedJob(100_000),
  printerId: printer3Row.id,
  printerName: printer3Row.name,
};

// `admin` and `staff` are kept for the original journeys: an owner and a printer.
const users = { admin: roles.ADMIN, staff: roles.PRODUCTION, printer2, roles, jobs, run };
writeFileSync(new URL("../.test-users.json", import.meta.url), JSON.stringify(users, null, 2));
await prisma.$disconnect();
console.log("test users ready for roles:", ROLES.join(", "));
