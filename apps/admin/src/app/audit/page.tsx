"use client";

import { PageTitle, Shell } from "@/components/Shell";
import { useLoad } from "@/components/useLoad";
import { when } from "@/lib/api";

type Row = { id: string; at: string; actor: string | null; action: string; entity: string; entityId: string | null; meta: Record<string, unknown> | null };

export default function AuditPage() {
  const { data, error } = useLoad<Row[]>("/admin/audit?limit=200");
  return (
    <Shell admin>
      <PageTitle title="Audit history" />
      <p className="mb-4 max-w-2xl text-sm text-muted">
        Who approved, priced, published, changed settings or accounts, and when. Entries cannot be edited.
      </p>
      {error && <p role="alert" style={{ color: "var(--color-error)" }}>{error}</p>}
      {data && data.length === 0 && <p className="text-muted" role="status">Nothing recorded yet.</p>}
      {data && data.length > 0 && (
        <div className="table-wrap">
          <table className="table">
            <thead><tr><th>When</th><th>Who</th><th>Action</th><th>On</th><th>Details</th></tr></thead>
            <tbody>
              {data.map((r) => (
                <tr key={r.id}>
                  <td className="whitespace-nowrap text-muted">{when(r.at)}</td>
                  <td>{r.actor ?? "system"}</td>
                  <td className="font-mono text-sm">{r.action}</td>
                  <td className="text-muted">{r.entity}</td>
                  <td className="max-w-xs truncate font-mono text-xs text-muted">{r.meta ? JSON.stringify(r.meta) : ""}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Shell>
  );
}
