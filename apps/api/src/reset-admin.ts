/**
 * One-off local admin: deletes every user (and their sessions/designs/cart/orders via cascade)
 * and creates a single admin account. Local development database only — never run against production.
 */
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "./generated/prisma/client.js";
import { hashPassword } from "./auth/password.js";
import { config } from "./config.js";

const EMAIL = process.argv[2] ?? "beskijosphjr@gmail.com";
const PASSWORD = process.argv[3] ?? "@Beski2003";

const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: config.DATABASE_URL }) });

async function main() {
  // Delete in dependency order: Order has no onDelete:cascade from User, so children must go first.
  const jobs = await prisma.productionJob.deleteMany({});
  await prisma.refund.deleteMany({}); // Refund now has a foreign key to Order, so it must go before orders.
  const payments = await prisma.payment.deleteMany({});
  const orderItems = await prisma.orderItem.deleteMany({});
  const orders = await prisma.order.deleteMany({});
  const cartItems = await prisma.cartItem.deleteMany({});
  const designs = await prisma.design.deleteMany({});
  const addresses = await prisma.address.deleteMany({});
  const sessions = await prisma.session.deleteMany({});
  const { count } = await prisma.user.deleteMany({});
  console.log(
    `Deleted ${count} user(s), ${orders.count} order(s), ${orderItems.count} order item(s), ${payments.count} payment(s), ` +
      `${jobs.count} production job(s), ${cartItems.count} cart item(s), ${designs.count} design(s), ${addresses.count} address(es), ${sessions.count} session(s).`,
  );

  const admin = await prisma.user.create({
    data: {
      email: EMAIL.toLowerCase(),
      name: "Beski",
      role: "ADMIN",
      passwordHash: await hashPassword(PASSWORD),
      mustChangePassword: false,
      mfaEnabled: false,
    },
  });
  console.log(`Created admin ${admin.email}. Sign in at the staff app; two-step verification setup runs on first sign-in.`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
