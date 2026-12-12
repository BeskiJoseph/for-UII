"use client";

/** A row of filter buttons with optional counts. One is always selected. */
export function Chips<T extends string>({
  label, value, onChange, options, primary = false,
}: {
  label: string;
  value: T;
  onChange: (v: T) => void;
  options: { value: T; label: string; count?: number }[];
  /** Use the strong style for the main filter row and the quiet style for secondary rows. */
  primary?: boolean;
}) {
  return (
    <div role="group" aria-label={label} className="mb-3 flex flex-wrap gap-2">
      {options.map((o) => {
        const on = o.value === value;
        return (
          <button
            key={o.value || "all"}
            type="button"
            aria-pressed={on}
            className={`btn btn-sm ${on ? (primary ? "btn-primary" : "btn-secondary") : "btn-ghost"}`}
            onClick={() => onChange(o.value)}
          >
            {o.label}
            {o.count !== undefined && <span className="ml-1 opacity-70">({o.count})</span>}
          </button>
        );
      })}
    </div>
  );
}
