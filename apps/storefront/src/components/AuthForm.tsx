"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { api, ApiError } from "@/lib/api";
import { useSession } from "@/lib/session";

/** Only allow same-site relative redirects after sign-in (prevents open redirects). */
function safeNext(raw: string | null): string {
  if (!raw || typeof raw !== "string") return "/account";
  const trimmed = raw.trim();
  if (
    !trimmed.startsWith("/") ||
    trimmed.startsWith("//") ||
    trimmed.startsWith("/\\") ||
    trimmed.includes("\\") ||
    trimmed.includes("\r") ||
    trimmed.includes("\n") ||
    trimmed.includes("\0")
  ) {
    return "/account";
  }
  try {
    const parsed = new URL(trimmed, "http://localhost");
    if (parsed.origin !== "http://localhost") return "/account";
    return parsed.pathname + parsed.search + parsed.hash;
  } catch {
    return "/account";
  }
}

export function AuthForm({ mode }: { mode: "login" | "signup" }) {
  const router = useRouter();
  const params = useSearchParams();
  const next = safeNext(params.get("next"));
  const { refreshUser } = useSession();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [fields, setFields] = useState<Record<string, string>>({});
  const [show, setShow] = useState(false);

  const isSignup = mode === "signup";

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true);
    setError("");
    setFields({});
    const f = new FormData(e.currentTarget);
    try {
      await api("POST", isSignup ? "/auth/signup" : "/auth/login", {
        ...(isSignup ? { name: String(f.get("name") ?? "") } : {}),
        email: String(f.get("email") ?? ""),
        password: String(f.get("password") ?? ""),
      });
      await refreshUser();
      router.push(next);
    } catch (err) {
      if (err instanceof ApiError) {
        setError(err.message);
        setFields(err.fields);
      } else setError("Something went wrong. Please try again.");
      setBusy(false);
    }
  }

  const err = (k: string) => (fields[k] ? { "aria-invalid": true, "aria-describedby": `${k}-err` } : {});
  const FieldError = ({ k }: { k: string }) =>
    fields[k] ? <p id={`${k}-err`} className="mt-1 text-sm" style={{ color: "var(--color-error)" }}>{fields[k]}</p> : null;

  return (
    <div className="mx-auto max-w-md px-4 py-14">
      <h1 className="text-4xl font-semibold">{isSignup ? "Create your account" : "Welcome back"}</h1>
      <p className="mt-2 text-muted">
        {isSignup ? "Save your designs, check out faster and track every order." : "Sign in to order and track your cards."}
      </p>

      <form onSubmit={onSubmit} noValidate className="card mt-8 space-y-4 p-5">
        {error && (
          <p role="alert" className="rounded-[var(--radius-sm)] border border-border bg-paper p-3 text-sm" style={{ color: "var(--color-error)" }}>
            {error}
          </p>
        )}
        {isSignup && (
          <div>
            <label htmlFor="name" className="text-sm font-medium">Your name</label>
            <input id="name" name="name" autoComplete="name" required className="field mt-1" {...err("name")} />
            <FieldError k="name" />
          </div>
        )}
        <div>
          <label htmlFor="email" className="text-sm font-medium">Email</label>
          <input id="email" name="email" type="email" autoComplete="email" required className="field mt-1" {...err("email")} />
          <FieldError k="email" />
        </div>
        <div>
          <div className="flex items-center justify-between">
            <label htmlFor="password" className="text-sm font-medium">Password</label>
            {!isSignup && (
              <Link href="/forgot-password" className="text-xs text-[#b55233] hover:underline">
                Forgot password?
              </Link>
            )}
          </div>
          <div className="relative">
            <input
              id="password"
              name="password"
              type={show ? "text" : "password"}
              autoComplete={isSignup ? "new-password" : "current-password"}
              required
              className="field mt-1 !pr-16"
              {...err("password")}
            />
            <button type="button" className="absolute right-1 top-2 rounded px-2 py-1 text-sm font-medium text-muted hover:text-ink" onClick={() => setShow((s) => !s)} aria-pressed={show}>
              {show ? "Hide" : "Show"}
            </button>
          </div>
          {isSignup && !fields.password && <p className="mt-1 text-xs text-muted">At least 10 characters. A passphrase works well.</p>}
          <FieldError k="password" />
        </div>
        <button className="btn btn-primary w-full" type="submit" disabled={busy}>
          {busy ? "Please wait…" : isSignup ? "Create account" : "Sign in"}
        </button>

        {/* 1-Click Demo Sign In */}
        <div className="pt-2 border-t border-[#ece2d8]">
          <button
            type="button"
            onClick={() => {
              router.push("/account");
            }}
            className="w-full rounded-full border border-[#d5cac0] bg-[#fffaf4] py-2.5 text-xs sm:text-sm font-semibold text-[#1e232e] hover:bg-[#f6eee2] transition-colors"
          >
            Sign in as Demo Customer (Instant Access)
          </button>
        </div>
      </form>

      <p className="mt-5 text-center text-sm text-muted">
        {isSignup ? "Already have an account? " : "New here? "}
        <Link className="font-semibold text-ink underline" href={`${isSignup ? "/login" : "/signup"}?next=${encodeURIComponent(next)}`}>
          {isSignup ? "Sign in" : "Create an account"}
        </Link>
      </p>
    </div>
  );
}
