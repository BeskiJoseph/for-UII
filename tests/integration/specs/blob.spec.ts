import { describe, expect, it } from "vitest";
import { dataUrlToBlob } from "../../../packages/ui/src/blob.js";

describe("dataUrlToBlob", () => {
  it("converts a base64 PNG data URL to a Blob with image/png MIME type", async () => {
    // 1x1 transparent PNG base64
    const pngBase64 = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=";
    const dataUrl = `data:image/png;base64,${pngBase64}`;

    const blob = dataUrlToBlob(dataUrl);
    expect(blob).toBeInstanceOf(Blob);
    expect(blob.type).toBe("image/png");
    expect(blob.size).toBe(Buffer.from(pngBase64, "base64").length);

    const buf = Buffer.from(await blob.arrayBuffer());
    expect(buf.toString("base64")).toBe(pngBase64);
  });

  it("converts a base64 JPEG data URL to a Blob with image/jpeg MIME type", async () => {
    const raw = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46]);
    const dataUrl = `data:image/jpeg;base64,${raw.toString("base64")}`;

    const blob = dataUrlToBlob(dataUrl);
    expect(blob.type).toBe("image/jpeg");
    expect(blob.size).toBe(raw.length);

    const buf = Buffer.from(await blob.arrayBuffer());
    expect(buf.equals(raw)).toBe(true);
  });

  it("converts a base64 WebP data URL to a Blob with image/webp MIME type", async () => {
    const raw = Buffer.from("RIFF....WEBPVP8 ");
    const dataUrl = `data:image/webp;base64,${raw.toString("base64")}`;

    const blob = dataUrlToBlob(dataUrl);
    expect(blob.type).toBe("image/webp");
    expect(blob.size).toBe(raw.length);
  });

  it("handles URL-encoded non-base64 data URLs", async () => {
    const text = "Hello Magical Mails!";
    const dataUrl = `data:text/plain;charset=utf-8,${encodeURIComponent(text)}`;

    const blob = dataUrlToBlob(dataUrl);
    expect(blob.type).toBe("text/plain");
    const resultText = await blob.text();
    expect(resultText).toBe(text);
  });

  it("defaults to application/octet-stream when MIME type is missing", () => {
    const raw = Buffer.from([1, 2, 3, 4]);
    const dataUrl = `data:;base64,${raw.toString("base64")}`;

    const blob = dataUrlToBlob(dataUrl);
    expect(blob.type).toBe("application/octet-stream");
    expect(blob.size).toBe(4);
  });

  it("preserves exact byte contents across large binary payloads", async () => {
    // 64 KB pseudo-random buffer to test multi-byte integrity
    const largeBuf = Buffer.alloc(65536);
    for (let i = 0; i < largeBuf.length; i++) {
      largeBuf[i] = (i * 37) % 256;
    }
    const dataUrl = `data:image/png;base64,${largeBuf.toString("base64")}`;

    const blob = dataUrlToBlob(dataUrl);
    expect(blob.size).toBe(65536);
    const roundtrip = Buffer.from(await blob.arrayBuffer());
    expect(roundtrip.equals(largeBuf)).toBe(true);
  });

  it("throws clear error on malformed data URLs missing a comma", () => {
    expect(() => dataUrlToBlob("data:image/png;base64invalid")).toThrow(/missing comma separator/);
  });

  it("throws TypeError on non-string input", () => {
    expect(() => dataUrlToBlob(null as any)).toThrow(TypeError);
    expect(() => dataUrlToBlob(undefined as any)).toThrow(TypeError);
  });
});
