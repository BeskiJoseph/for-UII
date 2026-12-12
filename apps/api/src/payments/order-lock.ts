import type { Prisma } from "../generated/prisma/client.js";

export type Tx = Prisma.TransactionClient;

/** "succeeded" is the legacy value written by the old built-in fake payment. */
export const SUCCESS_STATUSES = ["captured", "succeeded"] as const;
export const isSuccessfulPayment = (status: string) => (SUCCESS_STATUSES as readonly string[]).includes(status);

/**
 * Row-lock an order for the rest of the transaction. Every code path that changes an order's payment, refund or
 * fulfilment state takes this lock FIRST (lock order: Order, then Payment/Refund/ProductionJob), so a payment
 * confirmation, a refund and a production-job change for the same order are serialised and cannot interleave.
 * A transaction alone does not give that guarantee under READ COMMITTED; the explicit lock does.
 */
export async function lockOrder(tx: Tx, orderId: string): Promise<void> {
  const rows = await tx.$queryRaw<{ id: string }[]>`SELECT "id" FROM "Order" WHERE "id" = ${orderId} FOR UPDATE`;
  if (rows.length === 0) throw new Error(`Order ${orderId} not found`);
}

/** Serialises work per customer (checkout). Released automatically at the end of the transaction. */
export async function lockUser(tx: Tx, userId: string): Promise<void> {
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${"checkout:" + userId}, 0))`;
}

export const DAY_MS = 24 * 60 * 60 * 1000;
