/**
 * Converts a data URL (e.g. "data:image/png;base64,...") into a native Blob without using `fetch()`.
 *
 * This completely avoids Content Security Policy (CSP) `connect-src` violations that occur when
 * `fetch(dataUrl)` is used in browsers enforcing strict CSP directives.
 */
export function dataUrlToBlob(dataUrl: string): Blob {
  if (typeof dataUrl !== "string") {
    throw new TypeError("Expected dataUrl to be a string.");
  }

  const commaIdx = dataUrl.indexOf(",");
  if (commaIdx === -1) {
    throw new Error("Invalid data URL: missing comma separator.");
  }

  const header = dataUrl.slice(0, commaIdx);
  const data = dataUrl.slice(commaIdx + 1);

  // Extract MIME type (default to application/octet-stream if missing)
  const mimeMatch = header.match(/^data:([^;,]+)/);
  const mimeType = mimeMatch && mimeMatch[1] ? mimeMatch[1] : "application/octet-stream";
  const isBase64 = header.includes(";base64");

  if (isBase64) {
    const binaryStr = atob(data);
    const len = binaryStr.length;
    const bytes = new Uint8Array(len);
    for (let i = 0; i < len; i++) {
      bytes[i] = binaryStr.charCodeAt(i);
    }
    return new Blob([bytes], { type: mimeType });
  }

  // URL-encoded data
  const decoded = decodeURIComponent(data);
  return new Blob([decoded], { type: mimeType });
}
