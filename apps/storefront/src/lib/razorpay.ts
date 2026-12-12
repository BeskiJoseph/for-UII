/**
 * Razorpay Standard Checkout (official checkout.js) in the browser.
 *
 * Only PUBLIC data is handled here: the Key ID, the Razorpay order id and the amount the server computed.
 * The Key Secret and webhook secret exist only on the API. Nothing the browser reports is trusted as "paid":
 * after checkout the response is sent to the API, which verifies it with Razorpay before an order is marked paid.
 */

export const CHECKOUT_SCRIPT = "https://checkout.razorpay.com/v1/checkout.js";

/** What POST /checkout and POST /orders/:id/payment return in `payment` for Razorpay. */
export type RazorpaySession = {
  provider: "razorpay";
  keyId: string;
  razorpayOrderId: string;
  /** Authoritative amount in minor units (paise / cents) and currency, from the server. */
  amount: number;
  currency: "USD";
  mode: "test" | "live";
  name: string;
  description: string;
  prefill: { name?: string; email?: string; contact?: string };
};

export type RazorpaySuccess = { razorpay_payment_id: string; razorpay_order_id: string; razorpay_signature: string };

export type RazorpayResult =
  | { kind: "success"; response: RazorpaySuccess }
  | { kind: "dismissed"; lastError?: string }
  | { kind: "unavailable"; message: string };

type RazorpayInstance = {
  open(): void;
  on(event: "payment.failed", cb: (r: { error?: { description?: string; reason?: string } }) => void): void;
};
type RazorpayCtor = new (options: Record<string, unknown>) => RazorpayInstance;

declare global {
  interface Window {
    Razorpay?: RazorpayCtor;
  }
}

let loading: Promise<void> | null = null;

/** Loads checkout.js once. Resolves immediately if it is already present. */
export function loadCheckoutScript(timeoutMs = 15000): Promise<void> {
  if (typeof window === "undefined") return Promise.reject(new Error("Checkout can only load in the browser."));
  if (window.Razorpay) return Promise.resolve();
  if (loading) return loading;
  loading = new Promise<void>((resolve, reject) => {
    const s = document.createElement("script");
    s.src = CHECKOUT_SCRIPT;
    s.async = true;
    const timer = window.setTimeout(() => fail("timeout"), timeoutMs);
    const fail = (why: string) => {
      window.clearTimeout(timer);
      s.remove();
      loading = null; // allow a retry after a network error
      reject(new Error(`Could not load the payment window (${why}).`));
    };
    s.onload = () => {
      window.clearTimeout(timer);
      window.Razorpay ? resolve() : fail("not available");
    };
    s.onerror = () => fail("network");
    document.head.appendChild(s);
  });
  return loading;
}

/**
 * Opens Razorpay Checkout for an order the server already created. Resolves once, with:
 *  - success: the customer paid in Checkout (still unverified; send it to the API);
 *  - dismissed: the customer closed Checkout (optionally with the last failure message from a failed attempt);
 *  - unavailable: Checkout could not be loaded or opened.
 * Razorpay's built-in retry stays on, so a failed attempt lets the customer try another method in the same window.
 */
export async function openRazorpayCheckout(session: RazorpaySession): Promise<RazorpayResult> {
  try {
    await loadCheckoutScript();
  } catch (e) {
    return { kind: "unavailable", message: e instanceof Error ? e.message : "Could not load the payment window." };
  }
  return new Promise<RazorpayResult>((resolve) => {
    let lastError: string | undefined;
    let settled = false;
    const done = (r: RazorpayResult) => {
      if (settled) return;
      settled = true;
      resolve(r);
    };
    try {
      const rzp = new window.Razorpay!({
        key: session.keyId,
        order_id: session.razorpayOrderId,
        // amount/currency are shown by Checkout for display; Razorpay charges the amount stored on the order itself.
        amount: session.amount,
        currency: session.currency,
        name: session.name,
        description: session.description,
        prefill: session.prefill,
        theme: { color: "#1f2937" },
        retry: { enabled: true, max_count: 4 },
        modal: {
          confirm_close: true,
          ondismiss: () => done({ kind: "dismissed", lastError }),
        },
        handler: (response: RazorpaySuccess) => done({ kind: "success", response }),
      });
      rzp.on("payment.failed", (r) => {
        lastError = r.error?.description ?? r.error?.reason ?? "The payment did not go through.";
      });
      rzp.open();
    } catch {
      done({ kind: "unavailable", message: "Could not open the payment window." });
    }
  });
}
