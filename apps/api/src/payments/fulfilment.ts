import { DAY_MS, type Tx } from "./order-lock.js";

export type ProductionSettingsLite = { generalDays: number; premiumDays: number };

/**
 * THE one place an order becomes paid and fulfilment is triggered. Every payment path (Razorpay browser
 * verification, Razorpay webhook, sweeper reconciliation, the fake test payment) ends here, inside a transaction
 * that already holds the order row lock.
 *
 * Exactly-once guarantees:
 *   - the PENDING_PAYMENT -> PAID update is conditional, so only one caller can flip the order;
 *   - production jobs are only created by the caller that flipped it, and ProductionJob.orderItemId is UNIQUE;
 *   - only the cart lines that were just paid for are removed (a newer cart is untouched).
 * Returns false (and does nothing else) when the order was not awaiting payment.
 */
export async function finalizeOrderPaid(tx: Tx, orderId: string, settings: ProductionSettingsLite): Promise<boolean> {
  const flipped = await tx.order.updateMany({ where: { id: orderId, status: "PENDING_PAYMENT" }, data: { status: "PAID", paidAt: new Date() } });
  if (flipped.count === 0) return false;

  const order = await tx.order.findUniqueOrThrow({ where: { id: orderId }, include: { items: true } });
  const now = Date.now();
  await tx.productionJob.createMany({
    data: order.items.map((item) => ({
      orderItemId: item.id,
      tier: item.tier,
      dueAt: new Date(now + (item.tier === "PREMIUM" ? settings.premiumDays : settings.generalDays) * DAY_MS),
    })),
    skipDuplicates: true,
  });
  await tx.cartItem.deleteMany({ where: { userId: order.userId, designId: { in: order.items.map((i) => i.designId) } } });
  return true;
}
