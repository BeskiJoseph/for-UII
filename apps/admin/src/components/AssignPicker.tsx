"use client";

import { useState } from "react";
import { ApiError } from "@/lib/api";

export type AssignOption = { id: string; name: string; detail: string };

/**
 * Pick a person and press Assign. Nothing is saved until you do, only people who can actually take the
 * work are offered (with how much they already have), and failures are shown instead of swallowed.
 * Used for print jobs, support tickets and technical incidents so all three behave the same way.
 */
export function AssignPicker({
  title, currentId, currentName, noneText, options, emptyHint, onSave,
}: {
  title: string;
  currentId: string | null;
  currentName: string | null;
  /** Shown when nobody is assigned yet. */
  noneText: string;
  options: AssignOption[];
  /** Shown when there is nobody to choose from. */
  emptyHint: string;
  onSave: (assigneeId: string | null) => Promise<void>;
}) {
  const [choice, setChoice] = useState(currentId ?? "");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const changed = choice !== (currentId ?? "");

  async function save() {
    setBusy(true);
    setMsg(null);
    try {
      await onSave(choice || null);
      const who = options.find((o) => o.id === choice)?.name;
      setMsg({ ok: true, text: choice ? `Assigned to ${who}.` : "No longer assigned to anyone." });
    } catch (e) {
      setMsg({ ok: false, text: e instanceof ApiError ? e.message : "Could not assign." });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="card p-5">
      <h2 className="text-lg font-semibold">{title}</h2>
      <p className="mt-1 text-sm text-muted">{currentName ? `Currently: ${currentName}` : noneText}</p>
      <label htmlFor="assignee" className="mt-3 block text-sm font-medium">Assign to</label>
      <select id="assignee" className="field mt-1" value={choice} onChange={(e) => { setChoice(e.target.value); setMsg(null); }} disabled={busy}>
        <option value="">Nobody</option>
        {options.map((o) => <option key={o.id} value={o.id}>{o.name} ({o.detail})</option>)}
      </select>
      {options.length === 0 && <p className="mt-2 text-xs text-muted">{emptyHint}</p>}
      {msg && <p role={msg.ok ? "status" : "alert"} className="mt-2 text-sm" style={{ color: msg.ok ? "var(--color-success)" : "var(--color-error)" }}>{msg.text}</p>}
      <button className="btn btn-primary btn-sm mt-3" disabled={!changed || busy} onClick={() => void save()}>{busy ? "Saving…" : "Assign"}</button>
    </div>
  );
}

/** "3 open jobs" style counts. */
export const countLabel = (n: number, one: string, many = `${one}s`) => `${n} open ${n === 1 ? one : many}`;
