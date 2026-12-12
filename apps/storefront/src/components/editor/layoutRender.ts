import { FabricImage, Rect, StaticCanvas, Textbox } from "fabric";
import type { Region } from "@magicalmails/configuration";
import { editorFonts } from "./fonts";
import { PX_PER_MM, type PanelSpec } from "./geometry";
import { staticCanvasToBlob } from "./images";

/** What a customer filled in for one editable area. */
export type PhotoValue = {
  dataUrl: string;
  /** Pixel size of the stored picture. */
  w: number;
  h: number;
  name: string;
  /** 1 = the photo just covers the box; larger zooms in. */
  zoom: number;
  /** -1..1: where the photo sits when it is bigger than the box. 0 is centred. */
  dx: number;
  dy: number;
};
export type RegionValue = { text?: string; photo?: PhotoValue };
/** { panelId: { regionId: value } }. This is exactly what is saved as the design document. */
export type LayoutValues = Record<string, Record<string, RegionValue>>;

const PT_TO_PX = (25.4 / 72) * PX_PER_MM;

/** Saved designs name fonts by their stable label ("Fraunces"); the page loads them under generated names. */
export function fontFor(name: string | undefined): string {
  const hit = name ? editorFonts.find((f) => f.label === name || f.label.startsWith(name)) : undefined;
  return (hit ?? editorFonts[0]).family;
}

export async function loadRegionFonts(regions: Region[]) {
  const wanted = new Set<string>();
  for (const r of regions) {
    if (r.type !== "text") continue;
    const fam = fontFor(r.defaultFontFamily);
    wanted.add(`${r.defaultBold ? 700 : 400} ${r.defaultItalic ? "italic " : ""}16px "${fam}"`);
  }
  await Promise.all([...wanted].map((f) => document.fonts.load(f).catch(() => [])));
}

const bgCache = new Map<string, Promise<string>>();
/** Downloads a picture once and hands back a local address, so the canvas is never blocked by cross-origin rules. */
export function localImage(url: string): Promise<string> {
  let p = bgCache.get(url);
  if (!p) {
    p = fetch(url, { mode: "cors", credentials: "include" })
      .then((r) => {
        if (!r.ok) throw new Error("Could not load the card background.");
        return r.blob();
      })
      .then((b) => URL.createObjectURL(b));
    p.catch(() => bgCache.delete(url));
    bgCache.set(url, p);
  }
  return p;
}

/** The scale that makes a photo just cover its box, times the customer's zoom. */
export function photoScale(p: PhotoValue, r: Region) {
  return Math.max(r.width / p.w, r.height / p.h) * p.zoom;
}

/** Print resolution of a placed photo, in dots per inch. */
export function photoDpi(p: PhotoValue, r: Region) {
  return Math.round((PX_PER_MM * 25.4) / photoScale(p, r));
}

/**
 * Draws one panel: the designer's finished background, then the customer's text and photos in the designer's
 * boxes. The same function makes the on-screen preview, the proof and the 300 dpi print file, so what the
 * customer sees is what prints. `hints` adds dashed boxes and prompts for empty areas; it is never used for print.
 */
export async function composePanel(opts: {
  bgUrl: string;
  spec: PanelSpec;
  regions: Region[];
  values: Record<string, RegionValue>;
  hints: boolean;
}): Promise<StaticCanvas> {
  const { bgUrl, spec, regions, values, hints } = opts;
  const el = document.createElement("canvas");
  const sc = new StaticCanvas(el, { width: spec.width, height: spec.height, backgroundColor: "#ffffff", enableRetinaScaling: false });

  const bg = await FabricImage.fromURL(await localImage(bgUrl));
  bg.set({ originX: "left", originY: "top", left: 0, top: 0, scaleX: spec.width / bg.width, scaleY: spec.height / bg.height });
  sc.add(bg);

  for (const r of regions) {
    const v = values[r.id];
    if (r.type === "image") {
      if (v?.photo) {
        const p = v.photo;
        const img = await FabricImage.fromURL(p.dataUrl);
        const s = photoScale(p, r);
        const overX = Math.max(0, p.w * s - r.width) / 2;
        const overY = Math.max(0, p.h * s - r.height) / 2;
        img.set({
          originX: "center",
          originY: "center",
          scaleX: s,
          scaleY: s,
          left: r.x + r.width / 2 - p.dx * overX,
          top: r.y + r.height / 2 - p.dy * overY,
          clipPath: new Rect({ left: r.x, top: r.y, width: r.width, height: r.height, originX: "left", originY: "top", absolutePositioned: true }),
        });
        sc.add(img);
      } else if (hints) {
        sc.add(
          new Rect({ left: r.x, top: r.y, width: r.width, height: r.height, originX: "left", originY: "top", fill: "rgba(29,95,168,0.08)", stroke: "#1d5fa8", strokeWidth: 3, strokeDashArray: [10, 8] }),
          new Textbox(`Add ${r.label.toLowerCase()}`, {
            left: r.x, top: r.y + r.height / 2, width: r.width, originX: "left", originY: "center",
            fontFamily: fontFor("Inter"), fontSize: Math.max(14, Math.min(28, r.width * 0.08)), fill: "#1d5fa8", textAlign: "center",
          }),
        );
      }
      continue;
    }

    const typed = (v?.text ?? "").trim();
    if (!typed && !hints) continue;
    const size = (r.defaultFontSize ?? 24) * PT_TO_PX;
    const tb = new Textbox(typed || `Your ${r.label.toLowerCase()}`, {
      left: r.x,
      top: r.y,
      width: r.width,
      originX: "left",
      originY: "top",
      fontFamily: fontFor(r.defaultFontFamily),
      fontSize: size,
      ...(r.lineHeight ? { lineHeight: r.lineHeight } : {}),
      ...(r.charSpacing ? { charSpacing: r.charSpacing } : {}),
      fontWeight: r.defaultBold ? "700" : "400",
      fontStyle: r.defaultItalic ? "italic" : "normal",
      fill: typed ? (r.defaultColor ?? "#1f2430") : "#8a8f98",
      textAlign: r.align ?? "left",
    });
    // Long messages shrink to stay inside the box the designer drew, never below 55% of the intended size.
    let fs = size;
    while (tb.height > r.height && fs > size * 0.55) {
      fs *= 0.94;
      tb.set({ fontSize: fs });
    }
    sc.add(tb);
  }

  sc.renderAll();
  return sc;
}

export async function panelToJpeg(sc: StaticCanvas, spec: PanelSpec, targetWidth: number): Promise<string> {
  const url = sc.toDataURL({ format: "jpeg", quality: 0.88, multiplier: targetWidth / spec.width, enableRetinaScaling: false });
  await sc.dispose();
  return url;
}

export async function panelToPng(sc: StaticCanvas, multiplier: number): Promise<Blob> {
  try {
    return await staticCanvasToBlob(sc, multiplier, "png");
  } finally {
    await sc.dispose();
  }
}
