import { FabricImage, StaticCanvas } from "fabric";
import type { PanelDocument, PanelSpec } from "@magicalmails/configuration";
import { dataUrlToBlob } from "@magicalmails/ui";
import { PRINT_SCALE, isCustomerArea, toRuntimeObjects, type SavedObject } from "./document";
import { loadStudioFonts } from "./fonts";

/**
 * Draws one panel exactly as it will print: background colour, uploaded artwork, then every element that is
 * NOT a customer-editable area (those are left out, because the customer's own text or photo goes there).
 * Done on an off-screen canvas so it never disturbs what the designer is looking at, and at print resolution.
 */
export async function renderPanelPng(spec: PanelSpec, doc: PanelDocument, artUrl: string | null): Promise<Blob> {
  await loadStudioFonts();

  const canvas = new StaticCanvas(undefined, { width: spec.width, height: spec.height, renderOnAddRemove: false });
  try {
    const fixed = (doc.objects as SavedObject[]).filter((o) => !isCustomerArea(o));
    await canvas.loadFromJSON({ objects: toRuntimeObjects(fixed) });

    // loadFromJSON resets the background, so set it afterwards.
    canvas.backgroundColor = doc.bg;
    if (artUrl) {
      const art = await FabricImage.fromURL(artUrl, { crossOrigin: "anonymous" });
      art.set({ left: 0, top: 0, originX: "left", originY: "top", scaleX: spec.width / (art.width || spec.width), scaleY: spec.height / (art.height || spec.height) });
      canvas.backgroundImage = art;
    }
    canvas.renderAll();

    // Prefer native canvas toBlob where supported
    if (typeof (canvas as any).toCanvasElement === "function") {
      try {
        const el = (canvas as any).toCanvasElement(PRINT_SCALE);
        if (el && typeof el.toBlob === "function") {
          const blob = await new Promise<Blob | null>((resolve) => el.toBlob(resolve, "image/png"));
          if (blob) return blob;
        }
      } catch {
        // Fall back to toDataURL below
      }
    }

    const dataUrl = canvas.toDataURL({ format: "png", multiplier: PRINT_SCALE, enableRetinaScaling: false });
    return dataUrlToBlob(dataUrl);
  } finally {
    canvas.dispose();
  }
}
