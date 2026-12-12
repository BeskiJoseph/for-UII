export const API = process.env.E2E_API_URL ?? "http://localhost:4000/v1";
export const SHOP_ORIGIN = "http://localhost:3000";
export const ADMIN_ORIGIN = "http://localhost:3001";

type Res<T = any> = { status: number; body: T; headers: Headers; raw: ArrayBuffer };

/** Tiny HTTP client with a cookie jar, standing in for a browser. */
export class Client {
  private jar = new Map<string, string>();
  constructor(private origin: string) {}

  async request<T = any>(method: string, path: string, body?: unknown, opts: { origin?: string | null; contentType?: string } = {}): Promise<Res<T>> {
    const headers: Record<string, string> = {};
    const origin = opts.origin === undefined ? this.origin : opts.origin;
    if (origin) headers.Origin = origin;
    if (this.jar.size) headers.Cookie = [...this.jar].map(([k, v]) => `${k}=${v}`).join("; ");
    let payload: BodyInit | undefined;
    if (body instanceof Uint8Array) {
      headers["Content-Type"] = opts.contentType ?? "image/png";
      payload = body as BodyInit;
    } else if (body !== undefined) {
      headers["Content-Type"] = "application/json";
      payload = JSON.stringify(body);
    }
    const res = await fetch(API + path, { method, headers, body: payload, redirect: "manual" });
    for (const c of res.headers.getSetCookie()) {
      const [pair] = c.split(";");
      const i = pair!.indexOf("=");
      const name = pair!.slice(0, i);
      const value = pair!.slice(i + 1);
      if (!value || /max-age=0|expires=thu, 01 jan 1970/i.test(c)) this.jar.delete(name);
      else this.jar.set(name, value);
    }
    const raw = await res.arrayBuffer();
    const text = new TextDecoder().decode(raw);
    let parsed: any = text;
    try {
      parsed = JSON.parse(text);
    } catch {
      /* binary or text */
    }
    return { status: res.status, body: parsed, headers: res.headers, raw };
  }

  get = <T = any>(p: string) => this.request<T>("GET", p);
  post = <T = any>(p: string, b?: unknown) => this.request<T>("POST", p, b ?? {});
  patch = <T = any>(p: string, b?: unknown) => this.request<T>("PATCH", p, b ?? {});
  put = <T = any>(p: string, b?: unknown) => this.request<T>("PUT", p, b);
  del = <T = any>(p: string) => this.request<T>("DELETE", p);
  hasCookie = (name: string) => this.jar.has(name);

  /** Multipart file upload (one field "file"), for layout background uploads. */
  async upload(method: "PUT" | "POST", path: string, buf: Buffer, filename: string, contentType: string): Promise<Res> {
    const headers: Record<string, string> = {};
    if (this.origin) headers.Origin = this.origin;
    if (this.jar.size) headers.Cookie = [...this.jar].map(([k, v]) => `${k}=${v}`).join("; ");
    const form = new FormData();
    form.set("file", new Blob([new Uint8Array(buf)], { type: contentType }), filename);
    const res = await fetch(API + path, { method, headers, body: form });
    for (const c of res.headers.getSetCookie()) {
      const [pair] = c.split(";");
      const i = pair!.indexOf("=");
      const name = pair!.slice(0, i);
      const value = pair!.slice(i + 1);
      if (!value) this.jar.delete(name);
      else this.jar.set(name, value);
    }
    const text = await res.text();
    let parsed: any = text;
    try {
      parsed = JSON.parse(text);
    } catch {
      /* ignore */
    }
    return { status: res.status, body: parsed, headers: res.headers, raw: new ArrayBuffer(0) };
  }
}
