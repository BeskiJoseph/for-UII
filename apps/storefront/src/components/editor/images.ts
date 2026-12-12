import { dataUrlToBlob } from "@magicalmails/ui";

export const ACCEPTED_IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp"] as const;
export const MAX_UPLOAD_BYTES = 15 * 1024 * 1024;
const MAX_SIDE = 2400;

export class ImageError extends Error {}

/** Detects the real type from magic bytes so a renamed file cannot slip through on extension or MIME alone. */
async function sniffType(file: File): Promise<"jpeg" | "png" | "webp" | null> {
  const buf = new Uint8Array(await file.slice(0, 12).arrayBuffer());
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return "jpeg";
  if (buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47) return "png";
  if (
    buf[0] === 0x52 && buf[1] === 0x49 && buf[2] === 0x46 && buf[3] === 0x46 &&
    buf[8] === 0x57 && buf[9] === 0x45 && buf[10] === 0x42 && buf[11] === 0x50
  ) return "webp";
  return null;
}

/**
 * Validates and re-encodes an uploaded image in the browser (strips metadata, caps the longest side).
 * Server-side validation and malware scanning still happen when uploads move to the API.
 */
export async function prepareImage(file: File): Promise<{ dataUrl: string; width: number; height: number }> {
  if (file.size > MAX_UPLOAD_BYTES) throw new ImageError("That file is larger than 15 MB. Please choose a smaller image.");
  const kind = await sniffType(file);
  if (!kind) throw new ImageError("Please choose a JPG, PNG or WebP image.");

  const bitmap = await createImageBitmap(file).catch(() => {
    throw new ImageError("We could not read that image. Try saving it again as a JPG or PNG.");
  });

  const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height));
  const width = Math.max(1, Math.round(bitmap.width * scale));
  const height = Math.max(1, Math.round(bitmap.height * scale));

  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new ImageError("Your browser could not process the image.");
  ctx.drawImage(bitmap, 0, 0, width, height);
  bitmap.close();

  // Keep PNG/WebP transparency; use JPEG for photos to keep drafts small.
  const dataUrl = kind === "jpeg" ? canvas.toDataURL("image/jpeg", 0.9) : canvas.toDataURL("image/png");
  return { dataUrl, width, height };
}

export { dataUrlToBlob } from "@magicalmails/ui";

/**
 * Converts a Fabric.js StaticCanvas to a native Blob at the given multiplier scale.
 * Prefers the native HTMLCanvasElement.toBlob() API where available, and falls back to
 * synchronous data URL decoding. Never uses fetch(), avoiding CSP connect-src violations.
 */
export async function staticCanvasToBlob(
  sc: any,
  multiplier: number,
  format: "png" | "jpeg" = "png",
  quality?: number,
): Promise<Blob> {
  const mimeType = format === "jpeg" ? "image/jpeg" : "image/png";

  // 1. Try native canvas element toBlob first (fastest, direct C++ memory encode, zero base64 overhead)
  if (typeof sc.toCanvasElement === "function") {
    try {
      const el = sc.toCanvasElement(multiplier);
      if (el && typeof el.toBlob === "function") {
        const blob = await new Promise<Blob | null>((resolve) => el.toBlob(resolve, mimeType, quality));
        if (blob) return blob;
      }
    } catch {
      // Fall back to toDataURL below
    }
  }

  // 2. Direct Base64 to Blob conversion (100% CSP compliant, avoids fetch(dataUrl))
  const dataUrl = sc.toDataURL({
    format,
    multiplier,
    quality: format === "jpeg" ? (quality ?? 0.88) : undefined,
    enableRetinaScaling: false,
  });
  return dataUrlToBlob(dataUrl);
}
