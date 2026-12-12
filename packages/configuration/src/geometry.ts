import type { PanelId, Product } from "./catalogue";

/** Design units: 1 mm = 4 px. Both the storefront editor and the admin layout tool use this convention,
 * independent of screen zoom, so saved coordinates (designs and layout regions) are always comparable. */
export const PX_PER_MM = 4;

export type PanelSpec = {
  id: PanelId;
  label: string;
  /** Full panel size including bleed, in design px. */
  width: number;
  height: number;
  /** Bleed and safe inset in design px. */
  bleed: number;
  safe: number;
};

const LABELS: Record<PanelId, string> = {
  front: "Front",
  back: "Back",
  "outside-back": "Outside back",
  "inside-left": "Inside left",
  "inside-right": "Inside right",
};

export function panelSpecs(p: Product): PanelSpec[] {
  const trimW = p.foldedMm ? p.foldedMm.w : p.flatMm.w;
  const trimH = p.flatMm.h;
  return p.panels.map((id) => ({
    id,
    label: LABELS[id],
    width: Math.round((trimW + 2 * p.bleedMm) * PX_PER_MM),
    height: Math.round((trimH + 2 * p.bleedMm) * PX_PER_MM),
    bleed: p.bleedMm * PX_PER_MM,
    safe: p.safeMm * PX_PER_MM,
  }));
}
