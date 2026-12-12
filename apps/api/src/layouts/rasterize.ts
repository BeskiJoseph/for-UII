import { Canvas } from "@napi-rs/canvas";
import sharp from "sharp";

/**
 * Converts an uploaded background file (JPG, PNG, or PDF) into one PNG per page, sized to
 * exactly `targetPx` (the panel's print-resolution size), by cropping to cover and centering.
 *
 * PDF pages are rasterized with pdfjs-dist (pure JS parsing, no native deps) onto an
 * @napi-rs/canvas surface (prebuilt native binaries for Windows/Linux/macOS, so this works
 * both in local dev and in the Debian-based API Docker image with no extra OS packages).
 */

export class RasterizeError extends Error {}

const MAX_PDF_PAGES = 10;

function sniffKind(buf: Uint8Array): "jpeg" | "png" | "pdf" | null {
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return "jpeg";
  if (buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47) return "png";
  if (buf[0] === 0x25 && buf[1] === 0x50 && buf[2] === 0x44 && buf[3] === 0x46) return "pdf"; // "%PDF"
  return null;
}

async function fitToPng(buf: Buffer, targetPx: { w: number; h: number }): Promise<Buffer> {
  const img = sharp(buf, { limitInputPixels: 120_000_000 });
  const meta = await img.metadata();
  const srcW = meta.width ?? 0;
  const srcH = meta.height ?? 0;

  // If the upload is already the right shape (its aspect ratio matches the panel within 1.5%), stretch it
  // to fill exactly — no crop. This is the "correct size chosen" case, so the design lands precisely on the
  // trim/safe lines instead of having its edges shaved off by a cover-crop. A clearly mismatched upload still
  // falls back to cover-and-centre so it fills the bleed without distortion.
  const targetRatio = targetPx.w / targetPx.h;
  const srcRatio = srcW && srcH ? srcW / srcH : targetRatio;
  const matches = Math.abs(srcRatio - targetRatio) / targetRatio <= 0.015;

  return img
    .resize({ width: targetPx.w, height: targetPx.h, fit: matches ? "fill" : "cover", position: "centre" })
    .png()
    .toBuffer();
}

async function rasterizePdfPages(buf: Buffer, targetPx: { w: number; h: number }): Promise<Buffer[]> {
  // pdfjs-dist's legacy Node build avoids browser-only APIs (DOM, Worker) that aren't available server-side.
  const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
  const doc = await pdfjs.getDocument({ data: new Uint8Array(buf), isEvalSupported: false } as never).promise;
  if (doc.numPages < 1) throw new RasterizeError("That PDF has no pages.");
  if (doc.numPages > MAX_PDF_PAGES) {
    throw new RasterizeError(`That PDF has ${doc.numPages} pages; only up to ${MAX_PDF_PAGES} are supported.`);
  }

  const pages: Buffer[] = [];
  for (let i = 1; i <= doc.numPages; i++) {
    const page = await doc.getPage(i);
    const baseViewport = page.getViewport({ scale: 1 });
    // Guard against degenerate/near-zero dimensions in malicious PDFs designed to cause divide-by-zero or OOM
    if (!baseViewport.width || !baseViewport.height || baseViewport.width < 10 || baseViewport.height < 10) {
      throw new RasterizeError("PDF page dimensions are invalid or too small.");
    }

    // Render at least as large as the target print size on both axes, so fitToPng can fit it without
    // upscaling a too-small raster. No extra overscale, so a correctly-sized PDF fits exactly (no crop).
    const scale = Math.max(targetPx.w / baseViewport.width, targetPx.h / baseViewport.height);
    if (scale > 20 || !Number.isFinite(scale)) {
      throw new RasterizeError("PDF page scaling is out of acceptable bounds.");
    }

    const viewport = page.getViewport({ scale });
    const canvasW = Math.ceil(viewport.width);
    const canvasH = Math.ceil(viewport.height);
    // Strict upper bounds on canvas dimensions and memory footprint to prevent memory exhaustion
    if (canvasW > 10000 || canvasH > 10000 || canvasW * canvasH > 60_000_000) {
      throw new RasterizeError("PDF rendered page exceeds maximum allowed canvas resolution.");
    }

    const canvas = new Canvas(canvasW, canvasH);
    const ctx = canvas.getContext("2d");
    await page.render({ canvas: canvas as never, canvasContext: ctx as never, viewport }).promise;
    pages.push(await fitToPng(canvas.toBuffer("image/png"), targetPx));
  }
  return pages;
}


/**
 * Rasterizes one uploaded file into panel-ready PNG(s).
 * - JPG/PNG: returns a single-element array (one image, fit to targetPx).
 * - PDF: returns one element per page (up to MAX_PDF_PAGES), each fit to targetPx.
 */
export async function rasterizeUpload(buf: Buffer, targetPx: { w: number; h: number }): Promise<Buffer[]> {
  if (buf.length < 8) throw new RasterizeError("That file could not be read.");
  const kind = sniffKind(buf);
  if (!kind) throw new RasterizeError("Please upload a JPG, PNG or PDF file.");

  if (kind === "pdf") return rasterizePdfPages(buf, targetPx);

  let meta;
  try {
    meta = await sharp(buf, { limitInputPixels: 120_000_000 }).metadata();
  } catch {
    throw new RasterizeError("That image could not be read.");
  }
  if (meta.format !== "jpeg" && meta.format !== "png") {
    throw new RasterizeError("Please upload a JPG, PNG or PDF file.");
  }
  return [await fitToPng(buf, targetPx)];
}
