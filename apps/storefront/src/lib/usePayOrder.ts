"use client";

import { useCallback, useRef, useState } from "react";
import { api, ApiError } from "./api";
import { openRazorpayCheckout, type RazorpaySession } from "./razorpay";

export type PayPhase = "idle" | "opening" | "confirming" | "paid" | "pending";

type Verify = { status: "paid" | "pending" | "failed" | "refunding" | "review"; orderStatus: string; message?: string };
type OrderState = { status: string; payment?: { status: string } };

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/**
 * Drives one payment for an existing unpaid order:
 *   server creates/reuses the Razorpay order -> Razorpay Checkout -> browser sends the result to the API ->
 *   the API verifies it with Razorpay. "paid" is shown only when the API says so.
 *
 * A ref lock (not just React state) blocks a second start while one is running, so a double click, Enter key
 * repeat or two quick taps can never open two payments. The server is idempotent as well.
 */
export function usePayOrder(onPaid: (orderId: string) => void) {
  const running = useRef(false);
  const [phase, setPhase] = useState<PayPhase>("idle");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const verifyWithRetry = useCallback(async (orderId: string, body: unknown): Promise<Verify> => {
    let last: unknown;
    for (let attempt = 0; attempt < 4; attempt++) {
      try {
        return await api<Verify>("POST", `/orders/${orderId}/payment/verify`, body);
      } catch (e) {
        last = e;
        // Safe to repeat: verification is idempotent on the server. Only transient failures are retried.
        const transient = e instanceof ApiError && (e.status === 0 || e.status >= 500 || e.status === 429);
        if (!transient) throw e;
        await sleep(800 * 2 ** attempt);
      }
    }
    throw last;
  }, []);

  /** Polls the order until the server reports it paid (the webhook may finish it a moment after the browser). */
  const waitUntilPaid = useCallback(async (orderId: string): Promise<boolean> => {
    for (let i = 0; i < 12; i++) {
      await sleep(i === 0 ? 1200 : 3000);
      try {
        const o = await api<OrderState>("GET", `/me/orders/${orderId}`);
        if (o.status !== "PENDING_PAYMENT" || o.payment?.status === "paid") return o.status !== "CANCELLED";
      } catch {
        /* keep trying */
      }
    }
    return false;
  }, []);

  const pay = useCallback(
    async (orderId: string, initial?: RazorpaySession) => {
      if (running.current) return;
      running.current = true;
      setError("");
      setNotice("");
      setPhase("opening");
      try {
        const session = initial ?? (await api<RazorpaySession>("POST", `/orders/${orderId}/payment`, {}));
        const result = await openRazorpayCheckout(session);

        if (result.kind === "unavailable") {
          setError(`${result.message} Nothing was charged. Please try again.`);
          setPhase("idle");
          return;
        }
        if (result.kind === "dismissed") {
          setNotice(
            result.lastError
              ? `${result.lastError} Nothing was charged. You can try again.`
              : "Payment cancelled. Your order is saved and nothing was charged. You can pay whenever you are ready.",
          );
          setPhase("idle");
          return;
        }

        setPhase("confirming");
        let v: Verify;
        try {
          v = await verifyWithRetry(orderId, result.response);
        } catch (e) {
          // The customer may have paid. Do not invite a second payment: send them to the order, which keeps checking.
          if (e instanceof ApiError && e.status >= 400 && e.status < 500 && e.status !== 429) {
            setError(e.message || "We could not verify this payment.");
            setPhase("idle");
            return;
          }
          setNotice("We could not confirm your payment yet. If you were charged, your order will update automatically. Please do not pay again.");
          setPhase("pending");
          onPaid(orderId); // the order page shows the real status and keeps polling
          return;
        }

        if (v.status === "paid") {
          setPhase("paid");
          onPaid(orderId);
        } else if (v.status === "pending") {
          setNotice(v.message ?? "We are confirming your payment with the bank. This takes a few seconds.");
          setPhase("pending");
          if (await waitUntilPaid(orderId)) {
            setPhase("paid");
          }
          onPaid(orderId);
        } else if (v.status === "failed") {
          setError(v.message ?? "The payment was not completed. You can try again.");
          setPhase("idle");
        } else {
          // refunding / review: money moved but the order cannot go ahead automatically.
          setNotice(v.message ?? "We received your payment but need to check it. We will be in touch.");
          setPhase("pending");
          onPaid(orderId);
        }
      } catch (e) {
        setError(e instanceof ApiError ? e.message : "Something went wrong. Nothing was charged. Please try again.");
        setPhase("idle");
      } finally {
        running.current = false;
      }
    },
    [onPaid, verifyWithRetry, waitUntilPaid],
  );

  return { phase, error, notice, pay, busy: phase === "opening" || phase === "confirming" };
}
