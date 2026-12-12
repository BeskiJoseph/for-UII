"use client";

import { DESIGN_FONTS } from "@magicalmails/configuration";
import type { Align, ArrangeMode, EditPatch, LayerInfo, SelInfo } from "./DesignCanvas";

const KIND_LABEL: Record<SelInfo["kind"], string> = {
  text: "Text", rect: "Rectangle", circle: "Circle", triangle: "Triangle", line: "Line", image: "Photo",
  photo: "Photo area", group: "Group", multi: "Several elements",
};

const ARRANGE: { mode: ArrangeMode; label: string }[] = [
  { mode: "left", label: "Left" }, { mode: "hcenter", label: "Centre" }, { mode: "right", label: "Right" },
  { mode: "top", label: "Top" }, { mode: "vcenter", label: "Middle" }, { mode: "bottom", label: "Bottom" },
];

export type PropertiesActions = {
  onPatch: (p: EditPatch) => void;
  onSelect: (id: string | null) => void;
  onDelete: () => void;
  onDuplicate: () => void;
  onLayer: (d: "forward" | "back") => void;
  onFlip: (axis: "x" | "y") => void;
  onFit: (mode: "cover" | "contain" | "stretch") => void;
  onAlign: (mode: ArrangeMode) => void;
  onDistribute: (axis: "x" | "y") => void;
  onGroup: () => void;
  onUngroup: () => void;
  onReplaceImage: () => void;
  onLayerFlag: (id: string, flag: "hidden" | "locked", value: boolean) => void;
};

/** Small labelled slider that shows its value. */
function Slider({ label, value, min, max, step = 1, suffix = "", onChange }: {
  label: string; value: number; min: number; max: number; step?: number; suffix?: string; onChange: (v: number) => void;
}) {
  return (
    <label className="block text-sm">
      {label} <span className="text-muted">({value}{suffix})</span>
      <input type="range" min={min} max={max} step={step} value={value} onChange={(e) => onChange(Number(e.target.value))} className="mt-1 w-full" />
    </label>
  );
}

function Num({ label, value, onChange, step = 0.5 }: { label: string; value: number; onChange: (v: number) => void; step?: number }) {
  return (
    <label className="block text-sm">{label}
      <input type="number" step={step} className="field mt-1" value={value} onChange={(e) => { const n = Number(e.target.value); if (Number.isFinite(n)) onChange(n); }} />
    </label>
  );
}

/** Controls for whatever is selected, plus the list of everything on the panel. */
export function Properties({
  sel, layers, readOnly, onPatch, onSelect, onDelete, onDuplicate, onLayer, onFlip, onFit, onAlign, onDistribute,
  onGroup, onUngroup, onReplaceImage, onLayerFlag,
}: { sel: SelInfo | null; layers: LayerInfo[]; readOnly: boolean } & PropertiesActions) {
  const isShape = sel?.kind === "rect" || sel?.kind === "circle" || sel?.kind === "triangle";
  const arrangeButtons = (
    <div className="grid grid-cols-3 gap-2" role="group" aria-label="Align">
      {ARRANGE.map((a) => (
        <button key={a.mode} type="button" className="btn btn-secondary btn-sm !px-2" onClick={() => onAlign(a.mode)}>{a.label}</button>
      ))}
    </div>
  );

  return (
    <div className="space-y-4">
      <section className="card p-4" aria-label="Selected element">
        <h2 className="text-base font-semibold">{sel ? KIND_LABEL[sel.kind] : "Selected element"}</h2>
        {!sel && <p className="mt-2 text-sm text-muted">Click something on the card to change it, or add an element from the left.</p>}

        {sel?.kind === "multi" && (
          <fieldset disabled={readOnly} className="mt-2 space-y-3 border-0 p-0">
            <p className="text-sm text-muted">{sel.count} elements selected. Move them together, line them up, or group them.</p>
            <div>
              <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-muted">Line up to each other</p>
              {arrangeButtons}
            </div>
            {sel.count >= 3 && (
              <div className="grid grid-cols-2 gap-2" role="group" aria-label="Space evenly">
                <button type="button" className="btn btn-secondary btn-sm" onClick={() => onDistribute("x")}>Space across</button>
                <button type="button" className="btn btn-secondary btn-sm" onClick={() => onDistribute("y")}>Space down</button>
              </div>
            )}
            <div className="flex flex-wrap gap-2">
              <button type="button" className="btn btn-secondary btn-sm" onClick={onGroup}>Group</button>
              <button type="button" className="btn btn-danger btn-sm" onClick={onDelete}>Delete {sel.count}</button>
            </div>
          </fieldset>
        )}

        {sel && sel.kind !== "multi" && (
          <fieldset disabled={readOnly} className="mt-3 space-y-3 border-0 p-0">
            {sel.kind === "text" && (
              <>
                <label className="block text-sm">Text
                  <textarea aria-label="Text content" className="field mt-1" rows={2} value={sel.text} onChange={(e) => onPatch({ text: e.target.value })} />
                </label>
                <label className="block text-sm">Font
                  <select className="field mt-1" value={sel.fontLabel} onChange={(e) => onPatch({ fontLabel: e.target.value })}>
                    {DESIGN_FONTS.map((f) => <option key={f} value={f}>{f}</option>)}
                  </select>
                </label>
                <div className="grid grid-cols-2 gap-3">
                  <label className="block text-sm">Size (pt)
                    <input type="number" min={6} max={300} className="field mt-1" value={sel.fontSizePt} onChange={(e) => onPatch({ fontSizePt: Number(e.target.value) || 12 })} />
                  </label>
                  <label className="block text-sm">Colour
                    <input type="color" className="field mt-1 h-10" value={sel.fill} onChange={(e) => onPatch({ fill: e.target.value })} />
                  </label>
                </div>
                <div className="flex flex-wrap gap-2" role="group" aria-label="Text style">
                  <button type="button" className="btn btn-secondary btn-sm !px-3" aria-pressed={sel.bold} aria-label="Bold" onClick={() => onPatch({ bold: !sel.bold })}><b>B</b></button>
                  <button type="button" className="btn btn-secondary btn-sm !px-3" aria-pressed={sel.italic} aria-label="Italic" onClick={() => onPatch({ italic: !sel.italic })}><i>I</i></button>
                  <button type="button" className="btn btn-secondary btn-sm !px-3" aria-pressed={sel.underline} aria-label="Underline" onClick={() => onPatch({ underline: !sel.underline })}><u>U</u></button>
                  {(["left", "center", "right"] as Align[]).map((a) => (
                    <button key={a} type="button" className="btn btn-secondary btn-sm !px-3" aria-pressed={sel.align === a} onClick={() => onPatch({ align: a })}>{a[0]!.toUpperCase() + a.slice(1)}</button>
                  ))}
                </div>
                <Slider label="Line height" value={sel.lineHeight} min={0.8} max={2.5} step={0.05} onChange={(v) => onPatch({ lineHeight: v })} />
                <Slider label="Letter spacing" value={sel.charSpacing} min={-50} max={600} step={10} onChange={(v) => onPatch({ charSpacing: v })} />
                <label className="flex items-center gap-2 text-sm">
                  <input type="checkbox" checked={sel.shadow} onChange={(e) => onPatch({ shadow: e.target.checked })} />
                  Soft shadow
                </label>
              </>
            )}

            {(isShape || sel.kind === "line") && (
              <>
                <div className="grid grid-cols-2 gap-3">
                  {isShape && (
                    <label className="block text-sm">Fill
                      <input type="color" className="field mt-1 h-10" value={sel.fill} onChange={(e) => onPatch({ fill: e.target.value })} />
                    </label>
                  )}
                  <label className="block text-sm">{isShape ? "Border" : "Colour"}
                    <input type="color" className="field mt-1 h-10" value={sel.stroke} onChange={(e) => onPatch({ stroke: e.target.value, strokeWidth: sel.strokeWidth || 2 })} />
                  </label>
                </div>
                <Slider label={isShape ? "Border thickness" : "Thickness"} value={sel.strokeWidth} min={0} max={30} onChange={(v) => onPatch({ strokeWidth: v })} />
                {sel.kind === "rect" && <Slider label="Rounded corners" value={sel.cornerRadius} min={0} max={120} onChange={(v) => onPatch({ cornerRadius: v })} />}
                {isShape && (
                  <button type="button" className="btn btn-secondary btn-sm" onClick={() => onFit("stretch")} disabled={sel.kind !== "rect"} title={sel.kind === "rect" ? undefined : "Rectangles only"}>
                    Fill the whole card
                  </button>
                )}
              </>
            )}

            {sel.kind === "image" && (
              <div className="space-y-3 rounded-[var(--radius-sm)] border border-border p-3">
                <p className="text-xs font-semibold uppercase tracking-wide text-muted">Picture</p>
                <div className="flex flex-wrap gap-2">
                  <button type="button" className="btn btn-secondary btn-sm" onClick={onReplaceImage}>Replace picture</button>
                  <button type="button" className="btn btn-secondary btn-sm" onClick={() => onFit("cover")}>Fill card</button>
                  <button type="button" className="btn btn-secondary btn-sm" onClick={() => onFit("contain")}>Fit inside</button>
                  <button type="button" className="btn btn-secondary btn-sm" onClick={() => onFlip("x")}>Flip across</button>
                  <button type="button" className="btn btn-secondary btn-sm" onClick={() => onFlip("y")}>Flip down</button>
                </div>
                <Slider label="Rounded corners" value={sel.radius} min={0} max={50} suffix="%" onChange={(v) => onPatch({ radius: v })} />
                <p className="text-xs font-semibold uppercase tracking-wide text-muted">Crop</p>
                <div className="grid grid-cols-2 gap-x-3 gap-y-2">
                  <Slider label="Left" value={sel.crop.l} min={0} max={45} suffix="%" onChange={(v) => onPatch({ crop: { ...sel.crop, l: v } })} />
                  <Slider label="Right" value={sel.crop.r} min={0} max={45} suffix="%" onChange={(v) => onPatch({ crop: { ...sel.crop, r: v } })} />
                  <Slider label="Top" value={sel.crop.t} min={0} max={45} suffix="%" onChange={(v) => onPatch({ crop: { ...sel.crop, t: v } })} />
                  <Slider label="Bottom" value={sel.crop.b} min={0} max={45} suffix="%" onChange={(v) => onPatch({ crop: { ...sel.crop, b: v } })} />
                </div>
              </div>
            )}

            {sel.kind !== "line" && sel.kind !== "group" && (
              <Slider label="See-through" value={Math.round((1 - sel.opacity) * 100)} min={0} max={95} suffix="%" onChange={(v) => onPatch({ opacity: 1 - v / 100 })} />
            )}

            {/* The line between fixed and customer-editable content. */}
            {sel.kind === "text" && (
              <div className="rounded-[var(--radius-sm)] border border-border p-3">
                <label className="flex items-start gap-2 text-sm font-medium">
                  <input type="checkbox" className="mt-1" checked={sel.customer} onChange={(e) => onPatch({ customer: e.target.checked })} />
                  <span>Customer can change this text<span className="block text-xs font-normal text-muted">Off: it is printed as part of the card and stays fixed.</span></span>
                </label>
                {sel.customer && (
                  <div className="mt-3 space-y-3">
                    <label className="block text-sm">Name shown to the customer
                      <input className="field mt-1" value={sel.label} maxLength={60} onChange={(e) => onPatch({ label: e.target.value })} placeholder="Greeting, Name, Message…" />
                    </label>
                    <label className="block text-sm">Longest allowed (characters)
                      <input type="number" min={1} max={500} className="field mt-1 max-w-32" value={sel.maxChars ?? ""} onChange={(e) => onPatch({ maxChars: e.target.value ? Number(e.target.value) : null })} />
                    </label>
                  </div>
                )}
              </div>
            )}

            {sel.kind === "photo" && (
              <div className="space-y-3 rounded-[var(--radius-sm)] border border-border p-3">
                <p className="text-xs text-muted">The customer places their own photo in this box. It is left blank in the printed background.</p>
                <label className="block text-sm">Name shown to the customer
                  <input className="field mt-1" value={sel.label} maxLength={60} onChange={(e) => onPatch({ label: e.target.value })} placeholder="Photo" />
                </label>
                <label className="flex items-center gap-2 text-sm">
                  <input type="checkbox" checked={sel.aspectLock} onChange={(e) => onPatch({ aspectLock: e.target.checked })} />
                  Keep the photo&rsquo;s proportions
                </label>
              </div>
            )}

            {/* Exact placement, in millimetres from the card's top-left corner (bleed included). */}
            <div className="rounded-[var(--radius-sm)] border border-border p-3">
              <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted">Position and size (mm)</p>
              <div className="grid grid-cols-2 gap-3">
                <Num label="Across" value={sel.xMm} onChange={(v) => onPatch({ xMm: v })} />
                <Num label="Down" value={sel.yMm} onChange={(v) => onPatch({ yMm: v })} />
                <Num label="Width" value={sel.wMm} onChange={(v) => onPatch({ wMm: v })} />
                {sel.kind !== "text" && sel.kind !== "line" && <Num label="Height" value={sel.hMm} onChange={(v) => onPatch({ hMm: v })} />}
                {!sel.customer && !sel.locked && <Num label="Turn (degrees)" value={sel.angle} step={1} onChange={(v) => onPatch({ angle: v })} />}
              </div>
            </div>

            {/* Layer role: customer area (above), locked in place, or hidden. Everything else is fixed artwork. */}
            <div className="rounded-[var(--radius-sm)] border border-border p-3">
              <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted">Layer</p>
              <label className="flex items-start gap-2 text-sm">
                <input type="checkbox" className="mt-1" checked={sel.locked} onChange={(e) => onPatch({ locked: e.target.checked })} />
                <span>Locked in place<span className="block text-xs text-muted">Cannot be moved or resized by accident.</span></span>
              </label>
              <label className="mt-2 flex items-start gap-2 text-sm">
                <input type="checkbox" className="mt-1" checked={false} onChange={() => onLayerFlag(sel.id, "hidden", true)} />
                <span>Hidden<span className="block text-xs text-muted">Kept in the layers list but not on the card. Show it again from the list below.</span></span>
              </label>
              <p className="mt-2 text-xs text-muted">
                {sel.customer ? "Role: the customer changes this." : sel.locked ? "Role: locked, printed as part of the card." : "Role: decorative, printed as part of the card."}
              </p>
            </div>

            <div className="space-y-2 border-t border-border pt-3">
              <p className="text-xs font-semibold uppercase tracking-wide text-muted">Line up on the card</p>
              {arrangeButtons}
              <div className="flex flex-wrap gap-2 pt-1">
                <button type="button" className="btn btn-secondary btn-sm" onClick={() => onLayer("forward")}>Bring forward</button>
                <button type="button" className="btn btn-secondary btn-sm" onClick={() => onLayer("back")}>Send back</button>
                <button type="button" className="btn btn-secondary btn-sm" onClick={onDuplicate}>Duplicate</button>
                {sel.kind === "group" && <button type="button" className="btn btn-secondary btn-sm" onClick={onUngroup}>Ungroup</button>}
                <button type="button" className="btn btn-danger btn-sm" onClick={onDelete}>Delete</button>
              </div>
            </div>
          </fieldset>
        )}
      </section>

      <section className="card p-4" aria-label="Everything on this panel">
        <h2 className="text-base font-semibold">On this panel</h2>
        {layers.length === 0 ? (
          <p className="mt-2 text-sm text-muted">Nothing yet.</p>
        ) : (
          <ul className="mt-2 space-y-1">
            {layers.map((l) => (
              <li key={l.id} className="flex items-center gap-1">
                <button
                  type="button"
                  className={`btn btn-sm min-w-0 flex-1 justify-between ${sel?.id === l.id ? "btn-secondary" : "btn-ghost"}`}
                  onClick={() => onSelect(l.id)}
                  disabled={readOnly || l.hidden}
                  title={l.hidden ? "Hidden. Show it to select it." : undefined}
                >
                  <span className={`truncate ${l.hidden ? "line-through opacity-60" : ""}`}>{l.name}</span>
                  {l.customer && <span className="ml-2 shrink-0 text-xs" style={{ color: "var(--color-info)" }}>Customer</span>}
                </button>
                <button type="button" className="btn btn-ghost btn-sm !px-2 text-xs" disabled={readOnly} aria-pressed={l.locked} aria-label={`${l.locked ? "Unlock" : "Lock"} ${l.name}`} onClick={() => onLayerFlag(l.id, "locked", !l.locked)}>
                  {l.locked ? "Locked" : "Lock"}
                </button>
                <button type="button" className="btn btn-ghost btn-sm !px-2 text-xs" disabled={readOnly} aria-pressed={l.hidden} aria-label={`${l.hidden ? "Show" : "Hide"} ${l.name}`} onClick={() => onLayerFlag(l.id, "hidden", !l.hidden)}>
                  {l.hidden ? "Show" : "Hide"}
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
