"use client";

import { useEffect, useState } from "react";
import { Dialog } from "./Dialog";

/** Yes/No question in a proper dialog. Replaces window.confirm. */
export function ConfirmDialog({
  open, title, children, confirmLabel, cancelLabel = "Cancel", danger = false, busy = false, error, onConfirm, onClose,
}: {
  open: boolean;
  title: string;
  children?: React.ReactNode;
  confirmLabel: string;
  cancelLabel?: string;
  danger?: boolean;
  busy?: boolean;
  error?: string;
  onConfirm: () => void | Promise<void>;
  onClose: () => void;
}) {
  return (
    <Dialog open={open} title={title} onClose={onClose}>
      {children && <div className="text-sm text-muted">{children}</div>}
      {error && <p role="alert" className="mt-3 text-sm" style={{ color: "var(--color-error)" }}>{error}</p>}
      <div className="mt-4 flex flex-col-reverse sm:flex-row justify-end gap-2">
        <button type="button" className="btn btn-ghost w-full sm:w-auto" onClick={onClose} disabled={busy}>{cancelLabel}</button>
        <button type="button" className={`btn ${danger ? "btn-danger" : "btn-primary"} w-full sm:w-auto`} onClick={() => void onConfirm()} disabled={busy}>
          {busy ? "Please wait…" : confirmLabel}
        </button>
      </div>
    </Dialog>
  );
}

/** Asks for a short written note, optionally with a choice first. Replaces window.prompt. */
export function NoteDialog({
  open, title, description, label, placeholder, confirmLabel, required = false, danger = false, busy = false, error, choice, onConfirm, onClose,
}: {
  open: boolean;
  title: string;
  description?: string;
  label: string;
  placeholder?: string;
  confirmLabel: string;
  /** When true the note must be filled in before the button is enabled. */
  required?: boolean;
  danger?: boolean;
  busy?: boolean;
  error?: string;
  /** Optional dropdown shown above the note, e.g. which team to route to. */
  choice?: { label: string; options: { value: string; label: string }[] };
  onConfirm: (note: string, choice: string) => void | Promise<void>;
  onClose: () => void;
}) {
  const [note, setNote] = useState("");
  const [picked, setPicked] = useState("");

  // Start fresh every time the dialog is opened.
  useEffect(() => {
    if (open) {
      setNote("");
      setPicked(choice?.options[0]?.value ?? "");
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const missing = required && note.trim().length === 0;
  return (
    <Dialog open={open} title={title} onClose={onClose}>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (!missing && !busy) void onConfirm(note.trim(), picked);
        }}
      >
        {description && <p className="text-sm text-muted">{description}</p>}
        {choice && (
          <div className="mt-3">
            <label htmlFor="dlg-choice" className="text-sm font-medium">{choice.label}</label>
            <select id="dlg-choice" className="field mt-1" value={picked} onChange={(e) => setPicked(e.target.value)}>
              {choice.options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
            </select>
          </div>
        )}
        <div className="mt-3">
          <label htmlFor="dlg-note" className="text-sm font-medium">{label}{!required && <span className="font-normal text-muted"> (optional)</span>}</label>
          <textarea id="dlg-note" className="field mt-1" rows={3} value={note} placeholder={placeholder} onChange={(e) => setNote(e.target.value)} />
        </div>
        {error && <p role="alert" className="mt-3 text-sm" style={{ color: "var(--color-error)" }}>{error}</p>}
        <div className="mt-4 flex flex-col-reverse sm:flex-row justify-end gap-2">
          <button type="button" className="btn btn-ghost w-full sm:w-auto" onClick={onClose} disabled={busy}>Cancel</button>
          <button className={`btn ${danger ? "btn-danger" : "btn-primary"} w-full sm:w-auto`} disabled={missing || busy}>{busy ? "Please wait…" : confirmLabel}</button>
        </div>
      </form>
    </Dialog>
  );
}
