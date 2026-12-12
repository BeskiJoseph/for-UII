const LABELS: Record<string, { text: string; color: string }> = {
  PENDING_PAYMENT: { text: "Awaiting payment", color: "var(--color-warning)" },
  PAID: { text: "Paid", color: "var(--color-info)" },
  IN_PRODUCTION: { text: "In production", color: "var(--color-info)" },
  SHIPPED: { text: "Shipped", color: "var(--color-success)" },
  CANCELLED: { text: "Cancelled", color: "var(--color-error)" },
  QUEUED: { text: "Queued", color: "var(--color-info)" },
  PRINTING: { text: "Printing", color: "var(--color-primary)" },
  PRINTED: { text: "Printed", color: "var(--color-secondary)" },
  QC_CHECK: { text: "Quality check", color: "var(--color-secondary)" },
  PACKED: { text: "Packed", color: "var(--color-secondary)" },
  ON_HOLD: { text: "On hold", color: "var(--color-warning)" },
};

export function StatusBadge({ status }: { status: string }) {
  const s = LABELS[status] ?? { text: status, color: "var(--color-muted)" };
  return (
    <span className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border border-border bg-surface px-2.5 py-0.5 text-sm font-medium" style={{ color: s.color }}>
      <span aria-hidden="true" className="inline-block size-2 rounded-full" style={{ background: s.color }} />
      {s.text}
    </span>
  );
}
