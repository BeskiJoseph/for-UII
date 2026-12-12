import { templates as starterStyles, type Layout, type Product, type Template } from "@magicalmails/configuration";

/** Where the browser reaches the API. */
export const PUBLIC_API = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000";

export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
    public fields: Record<string, string> = {},
  ) {
    super(message);
  }
}

/** Browser calls: cookies are sent so the API knows who is signed in. */
export async function api<T>(method: string, path: string, body?: unknown): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`${PUBLIC_API}/v1${path}`, {
      method,
      credentials: "include",
      headers: body === undefined ? undefined : { "Content-Type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    throw new ApiError(0, "We could not reach the server. Check your connection and try again.");
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const msg = Array.isArray(data?.message) ? data.message.join(" ") : (data?.message ?? "Something went wrong.");
    throw new ApiError(res.status, msg, data?.fields ?? {});
  }
  return data as T;
}

/** Server-side reads of public catalogue data (inside Docker this uses the internal network address). */
async function serverGet<T>(path: string): Promise<T> {
  const base = process.env.API_INTERNAL_URL ?? PUBLIC_API;
  const res = await fetch(`${base}/v1${path}`, { next: { revalidate: 20 } });
  if (!res.ok) throw new Error(`API ${path} failed with ${res.status}`);
  return (await res.json()) as T;
}

export const getProducts = () => serverGet<Product[]>("/products").catch(() => [] as Product[]);
export const getProduct = (slug: string) =>
  serverGet<Product>(`/products/${encodeURIComponent(slug)}`).catch(() => null);
/**
 * Starter styles ("start from a style"): a small fixed set of colour + headline seeds, held in code
 * (no admin templates in release 1). Returned as a resolved promise so call sites stay unchanged.
 */
export const getTemplates = (): Promise<Template[]> => Promise.resolve(starterStyles as Template[]);
export const getTemplate = (slug: string): Promise<Template | null> =>
  Promise.resolve((starterStyles as Template[]).find((t) => t.slug === slug) ?? null);
/** Live designs a customer can start from, for one card size or (no argument) all of them. Empty if none or on failure. */
export const getLayouts = (productSlug?: string) =>
  serverGet<Layout[]>(productSlug ? `/layouts?productSlug=${encodeURIComponent(productSlug)}` : "/layouts").catch(() => [] as Layout[]);
export const getLayout = (id: string) =>
  serverGet<Layout>(`/layouts/${encodeURIComponent(id)}`).catch(() => null);
