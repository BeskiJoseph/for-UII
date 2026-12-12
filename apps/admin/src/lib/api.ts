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

/** Uploads one file as multipart/form-data (field "file"). `api()` only speaks JSON, so files go through here. */
export async function upload<T = unknown>(method: "PUT" | "POST", path: string, file: Blob, filename: string): Promise<T> {
  const form = new FormData();
  form.append("file", file, filename);
  let res: Response;
  try {
    res = await fetch(`${PUBLIC_API}/v1${path}`, { method, credentials: "include", body: form });
  } catch {
    throw new ApiError(0, "We could not reach the server. Check your connection and try again.");
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const msg = Array.isArray(data?.message) ? data.message.join(" ") : (data?.message ?? "That upload failed.");
    throw new ApiError(res.status, msg, data?.fields ?? {});
  }
  return data as T;
}

export const money = (amount: number, currency: string) =>
  new Intl.NumberFormat("en-US", { style: "currency", currency: currency || "USD" }).format(amount / 100);

export const when = (iso: string) => new Date(iso).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });
