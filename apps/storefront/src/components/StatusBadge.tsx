const LABELS: Record<string, { text: string; color: string }> = {
  PENDING_PAYMENT: { text: "Awaiting payment", color: "var(--color-warning)" },
  PAID: { text: "Paid, in the queue", color: "var(--color-info)" },
  IN_PRODUCTION: { text: "Being printed", color: "var(--color-info)" },
  SHIPPED: { text: "Shipped", color: "var(--color-success)" },
  CANCELLED: { text: "Cancelled", color: "var(--color-error)" },
  QUEUED: { text: "In the queue", color: "var(--color-info)" },
  PRINTING: { text: "Printing", color: "var(--color-info)" },
  PRINTED: { text: "Printing", color: "var(--color-info)" },
  QC_CHECK: { text: "Printing", color: "var(--color-info)" },
  PACKED: { text: "Packed", color: "var(--color-info)" },
  ON_HOLD: { text: "On hold", color: "var(--color-warning)" },
};

/** Status is always shown as text as well as colour, so it never relies on colour alone. */
export function StatusBadge({ status }: { status: string }) {
  const s = LABELS[status] ?? { text: status, color: "var(--color-muted)" };
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full border border-border bg-surface px-2.5 py-0.5 text-sm font-medium" style={{ color: s.color }}>
      <span aria-hidden="true" className="inline-block size-2 rounded-full" style={{ background: s.color }} />
      {s.text}
    </span>
  );
}
