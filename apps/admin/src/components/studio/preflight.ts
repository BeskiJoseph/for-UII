import { DESIGN_FONTS, PX_PER_MM, type PanelDocument, type PanelSpec } from "@magicalmails/configuration";
import { PT_TO_PX, boxOf, isCustomerArea, type SavedObject } from "./document";

/** One thing the designer should look at before submitting. Errors block submission; warnings ask for a decision. */
export type PreflightIssue = {
  level: "error" | "warning";
  /** Panel id, or "all" for a problem with the whole template. */
  panel: string;
  text: string;
};

const MIN_TEXT_PT = 7;
/** Below this, a placed picture will print visibly soft. */
const WARN_DPI = 200;
const STRONG_DPI = 100;

const num = (v: unknown, fallback = 0) => (typeof v === "number" && Number.isFinite(v) ? v : fallback);
const typeOf = (o: SavedObject) => String(o.type ?? "").toLowerCase();

/**
 * Checks every panel against its card specification: pictures that are too small, text that could be trimmed off
 * or is too small to read, customer areas that would be cut off, fonts outside the approved list, and panels with
 * nothing on them. It reads the saved document, so it can run without the canvas.
 */
export function runPreflight(
  specs: PanelSpec[],
  docs: Record<string, PanelDocument | undefined>,
  hasArt: Record<string, boolean>,
): PreflightIssue[] {
  const issues: PreflightIssue[] = [];
  const allowed = new Set<string>(DESIGN_FONTS);
  let customerAreas = 0;

  for (const s of specs) {
    const doc = docs[s.id];
    const objects = ((doc?.objects ?? []) as SavedObject[]).filter((o) => o.visible !== false);
    const label = s.label;

    if (objects.length === 0 && !hasArt[s.id]) {
      issues.push({ level: "warning", panel: s.id, text: `${label} has nothing on it. It will print as a plain colour.` });
    }

    const inset = s.bleed + s.safe;
    for (const o of objects) {
      const name = o.data?.name || (typeOf(o) === "textbox" ? "Text" : "An element");
      const b = boxOf(o);
      const customer = isCustomerArea(o);
      if (customer) customerAreas += 1;

      // A customer area outside the trim line would be cut off: the customer's words or photo would not print.
      if (customer && (b.x < s.bleed - 1 || b.y < s.bleed - 1 || b.x + b.w > s.width - s.bleed + 1 || b.y + b.h > s.height - s.bleed + 1)) {
        issues.push({ level: "error", panel: s.id, text: `${label}: "${o.data?.label || name}" reaches past the trim line, so part of what the customer adds would be cut off.` });
      }

      if (typeOf(o) === "textbox") {
        const pt = (num(o.fontSize, 24) * num(o.scaleY, 1)) / PT_TO_PX;
        if (pt < MIN_TEXT_PT) issues.push({ level: "warning", panel: s.id, text: `${label}: "${name}" is ${Math.round(pt * 10) / 10} pt, which is hard to read in print. Use ${MIN_TEXT_PT} pt or more.` });
        if (b.x < inset - 1 || b.y < inset - 1 || b.x + b.w > s.width - inset + 1 || b.y + b.h > s.height - inset + 1) {
          issues.push({ level: "warning", panel: s.id, text: `${label}: "${name}" is outside the safe area (green line) and could be trimmed.` });
        }
        const font = String(o.fontFamily ?? "");
        if (font && !allowed.has(font)) {
          issues.push({ level: "error", panel: s.id, text: `${label}: "${name}" uses "${font}", which is not in the approved font list.` });
        }
      }

      if (typeOf(o) === "image" && !o.data?.photo) {
        const widthIn = (num(o.width) * num(o.scaleX, 1)) / PX_PER_MM / 25.4;
        const dpi = widthIn > 0 ? Math.round(num(o.width) / widthIn) : 0;
        if (dpi > 0 && dpi < STRONG_DPI) {
          issues.push({ level: "warning", panel: s.id, text: `${label}: "${name}" is only about ${dpi} dpi and will print blurry. Use a larger original or make it smaller.` });
        } else if (dpi > 0 && dpi < WARN_DPI) {
          issues.push({ level: "warning", panel: s.id, text: `${label}: "${name}" is about ${dpi} dpi. It may print slightly soft.` });
        }
      }
    }
  }

  if (customerAreas === 0) {
    issues.push({ level: "warning", panel: "all", text: "No customer areas. Customers will not be able to add their own words or photos to this template." });
  }
  return issues;
}
