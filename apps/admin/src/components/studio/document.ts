import { PX_PER_MM, type PanelDocument, type Region } from "@magicalmails/configuration";
import { toRuntimeFont, toStableFont } from "./fonts";

/** 1 pt in design px (the canvas works in 4px per mm, text sizes are shown to people in points). */
export const PT_TO_PX = (25.4 / 72) * PX_PER_MM;

/** Print resolution of the finished background. The server resizes to the exact panel size. */
export const PRINT_DPI = 300;
/** Canvas px -> print px. */
export const PRINT_SCALE = PRINT_DPI / 25.4 / PX_PER_MM;

/** Extra fields we keep on every canvas object, saved with it. */
export type ObjData = {
  id: string;
  /** Shown in the layers list. */
  name?: string;
  /** Text only: the customer may change this text. */
  editable?: boolean;
  /** A rectangle that marks where the customer places their own photo. */
  photo?: boolean;
  label?: string;
  maxChars?: number;
  aspectLock?: boolean;
  /** Locked: printed as part of the card, and cannot be moved or resized by accident. */
  locked?: boolean;
  /** Images: rounded-corner mask as a percentage (50 makes a circle). */
  radius?: number;
  /** Images: how much of each edge is cropped away, in percent of the original picture. */
  crop?: { l: number; t: number; r: number; b: number };
};

/** A canvas object as stored in the saved document (Fabric's JSON plus our `data`). */
export type SavedObject = Record<string, unknown> & { type?: string; data?: ObjData };

/** Properties Fabric must include when it serialises an object, beyond its own. */
export const SERIALIZE_PROPS = ["data"];

export const newObjectId = () => `o${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;

export const isCustomerArea = (o: SavedObject) => !!(o.data?.editable || o.data?.photo);

/** Applies a font-name conversion to an object and, recursively, to anything inside a group. */
function mapFonts(o: SavedObject, convert: (family: string) => string): SavedObject {
  const self = typeof o.fontFamily === "string" ? { ...o, fontFamily: convert(o.fontFamily) } : o;
  return Array.isArray(self.objects) ? { ...self, objects: (self.objects as SavedObject[]).map((c) => mapFonts(c, convert)) } : self;
}

/** Stored fonts use stable names; the canvas needs the loaded font's real name. */
export const toRuntimeObjects = (objects: SavedObject[]): SavedObject[] => objects.map((o) => mapFonts(o, toRuntimeFont));

export const toSavedObjects = (objects: SavedObject[]): SavedObject[] => objects.map((o) => mapFonts(o, toStableFont));

const num = (v: unknown, fallback = 0) => (typeof v === "number" && Number.isFinite(v) ? v : fallback);
const HEX = /^#[0-9a-fA-F]{6}$/;
/** Pickers only produce #rrggbb; anything else falls back so a region never carries an invalid colour. */
export const toHex = (v: unknown, fallback = "#1f2430") => (typeof v === "string" && HEX.test(v) ? v : fallback);

/** Top-left corner and size of an object in canvas px, honouring its origin and scale. */
export function boxOf(o: SavedObject): { x: number; y: number; w: number; h: number } {
  const w = num(o.width) * num(o.scaleX, 1);
  const h = num(o.height) * num(o.scaleY, 1);
  const ox = o.originX === "center" ? -w / 2 : o.originX === "right" ? -w : 0;
  const oy = o.originY === "center" ? -h / 2 : o.originY === "bottom" ? -h : 0;
  return { x: num(o.left) + ox, y: num(o.top) + oy, w, h };
}

/**
 * The areas the customer can change, read straight from the canvas objects:
 * text marked "customer can edit" becomes a text area, and photo rectangles become photo areas.
 * Anything else stays fixed and ends up baked into the background.
 */
export function regionsFromObjects(objects: SavedObject[]): Region[] {
  const out: Region[] = [];
  for (const o of objects) {
    const d = o.data;
    if (!d) continue;
    if (o.visible === false) continue; // hidden elements are not on the card
    const b = boxOf(o);
    const base = { id: d.id, x: Math.max(0, Math.round(b.x)), y: Math.max(0, Math.round(b.y)), width: Math.max(1, Math.round(b.w)), height: Math.max(1, Math.round(b.h)) };
    if (d.photo) {
      out.push({ ...base, type: "image", label: (d.label || "Photo").slice(0, 60), ...(d.aspectLock ? { aspectLock: true } : {}) });
    } else if (d.editable && o.type?.toLowerCase() === "textbox") {
      const align = o.textAlign === "center" || o.textAlign === "right" ? o.textAlign : "left";
      const weight = String(o.fontWeight ?? "400");
      out.push({
        ...base,
        type: "text",
        label: (d.label || "Message").slice(0, 60),
        ...(d.maxChars ? { maxChars: d.maxChars } : {}),
        defaultFontFamily: toStableFont(String(o.fontFamily ?? "")).slice(0, 80) || undefined,
        defaultFontSize: Math.min(300, Math.max(6, Math.round((num(o.fontSize, 24) * num(o.scaleY, 1)) / PT_TO_PX))),
        defaultColor: toHex(o.fill),
        ...(o.lineHeight !== undefined && num(o.lineHeight, 1.16) !== 1.16 ? { lineHeight: Math.min(3, Math.max(0.6, num(o.lineHeight, 1.16))) } : {}),
        ...(num(o.charSpacing, 0) !== 0 ? { charSpacing: Math.min(1000, Math.max(-100, Math.round(num(o.charSpacing, 0)))) } : {}),
        align,
        ...(weight === "bold" || Number(weight) >= 600 ? { defaultBold: true } : {}),
        ...(o.fontStyle === "italic" ? { defaultItalic: true } : {}),
      });
    }
  }
  return out;
}

export const emptyDocument = (bg = "#ffffff"): PanelDocument => ({ bg, objects: [] });
