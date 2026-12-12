"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { api, ApiError } from "@/lib/api";
import { homeFor } from "@/lib/nav";
import { useSession } from "@/lib/session";

type Step = "credentials" | "change_password" | "mfa_setup" | "mfa_verify";

/** Each role lands on its own workspace home. */
const landing = homeFor;

export default function LoginPage() {
  const router = useRouter();
  const { me, refresh } = useSession();
  const [step, setStep] = useState<Step>("credentials");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [fields, setFields] = useState<Record<string, string>>({});
  const [qr, setQr] = useState<{ qrDataUrl: string; secret: string } | null>(null);
  const resumed = useRef(false);

  // Resume the right step ONCE, the first time we learn who is signed in (e.g. a page reload mid-flow).
  // After that, the step handlers drive navigation; we must not let later `me` refreshes reset the step,
  // which previously bounced a user who had just changed their password back to the change-password screen.
  useEffect(() => {
    if (me === undefined || resumed.current) return;
    resumed.current = true;
    if (me === null) return; // signed out: stay on the credentials step
    if (me.mustChangePassword) setStep("change_password");
    else if (!me.mfa.verified) setStep(me.mfa.enabled ? "mfa_verify" : "mfa_setup");
    else router.replace(landing(me)); // already fully signed in: go home
  }, [me, router]);

  useEffect(() => {
    if (step === "mfa_setup" && !qr) {
      api<{ qrDataUrl: string; secret: string }>("POST", "/staff/auth/mfa/setup", {})
        .then(setQr)
        .catch((e) => setError(e instanceof ApiError ? e.message : "Could not start setup."));
    }
  }, [step, qr]);

  async function run(fn: () => Promise<void>) {
    setBusy(true);
    setError("");
    setFields({});
    try {
      await fn();
    } catch (e) {
      if (e instanceof ApiError) {
        setError(e.message);
        setFields(e.fields);
      } else setError("Something went wrong. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  const onCredentials = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    void run(async () => {
      const r = await api<{ next: Step | "ok" }>("POST", "/staff/auth/login", { email: f.get("email"), password: f.get("password") });
      await refresh();
      if (r.next !== "ok") setStep(r.next);
    });
  };

  const onChange = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    void run(async () => {
      await api("POST", "/staff/auth/change-password", { current: f.get("current"), next: f.get("next") });
      const m = await refresh();
      setStep(m?.mfa.enabled ? "mfa_verify" : "mfa_setup");
    });
  };

  const onCode = (kind: "enable" | "verify") => (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    void run(async () => {
      await api("POST", `/staff/auth/mfa/${kind}`, { code: String(f.get("code") ?? "") });
      // The code was accepted, so the session is now fully verified. Refresh for the role, but never fall
      // back to /login on a refresh hiccup — the user is signed in, so always send them to a real home.
      const m = await refresh();
      const dest = m ? landing(m) : "/";
      router.replace(dest === "/login" ? "/" : dest);
    });
  };

  const FieldError = ({ k }: { k: string }) =>
    fields[k] ? <p className="mt-1 text-sm" style={{ color: "var(--color-error)" }}>{fields[k]}</p> : null;

  return (
    <main id="main" className="mx-auto max-w-md px-4 py-16">
      <p className="font-heading text-2xl font-semibold">Magical Mails <span className="text-muted">Studio</span></p>
      <h1 className="mt-6 text-3xl font-semibold">
        {step === "credentials" && "Staff sign in"}
        {step === "change_password" && "Choose a new password"}
        {step === "mfa_setup" && "Set up two-step verification"}
        {step === "mfa_verify" && "Enter your code"}
      </h1>

      {error && <p role="alert" className="mt-4 rounded-[var(--radius-sm)] border border-border bg-surface p-3 text-sm" style={{ color: "var(--color-error)" }}>{error}</p>}

      {step === "credentials" && (
        <form onSubmit={onCredentials} className="card mt-6 space-y-4 p-5">
          <div>
            <label htmlFor="email" className="text-sm font-medium">Email</label>
            <input id="email" name="email" type="email" autoComplete="username" required className="field mt-1" />
          </div>
          <div>
            <label htmlFor="password" className="text-sm font-medium">Password</label>
            <input id="password" name="password" type="password" autoComplete="current-password" required className="field mt-1" />
          </div>
          <button className="btn btn-primary w-full" disabled={busy}>{busy ? "Please wait…" : "Continue"}</button>
        </form>
      )}

      {step === "change_password" && (
        <form onSubmit={onChange} className="card mt-6 space-y-4 p-5">
          <p className="text-sm text-muted">You are using a temporary password. Choose your own to continue.</p>
          <div>
            <label htmlFor="current" className="text-sm font-medium">Temporary password</label>
            <input id="current" name="current" type="password" autoComplete="current-password" required className="field mt-1" />
            <FieldError k="current" />
          </div>
          <div>
            <label htmlFor="next" className="text-sm font-medium">New password</label>
            <input id="next" name="next" type="password" autoComplete="new-password" required className="field mt-1" />
            <p className="mt-1 text-xs text-muted">At least 10 characters.</p>
            <FieldError k="next" />
          </div>
          <button className="btn btn-primary w-full" disabled={busy}>{busy ? "Please wait…" : "Save password"}</button>
        </form>
      )}

      {step === "mfa_setup" && (
        <form onSubmit={onCode("enable")} className="card mt-6 space-y-4 p-5">
          <ol className="list-decimal space-y-1 pl-5 text-sm text-muted">
            <li>Open an authenticator app (Google Authenticator, Microsoft Authenticator, 1Password…).</li>
            <li>Scan this code, or type the key by hand.</li>
            <li>Enter the 6-digit code it shows.</li>
          </ol>
          {qr ? (
            <div className="flex flex-col items-center gap-2">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={qr.qrDataUrl} alt="QR code for your authenticator app" width={200} height={200} className="rounded border border-border" />
              <p className="break-all text-center font-mono text-xs text-muted">{qr.secret}</p>
            </div>
          ) : (
            <p className="text-sm text-muted" role="status">Preparing…</p>
          )}
          <div>
            <label htmlFor="code" className="text-sm font-medium">6-digit code</label>
            <input id="code" name="code" inputMode="numeric" autoComplete="one-time-code" pattern="\d{6}" maxLength={6} required className="field mt-1 tracking-widest" />
            <FieldError k="code" />
          </div>
          <button className="btn btn-primary w-full" disabled={busy || !qr}>{busy ? "Please wait…" : "Turn on and continue"}</button>
        </form>
      )}

      {step === "mfa_verify" && (
        <form onSubmit={onCode("verify")} className="card mt-6 space-y-4 p-5">
          <p className="text-sm text-muted">Open your authenticator app and enter the 6-digit code.</p>
          <div>
            <label htmlFor="code" className="text-sm font-medium">6-digit code</label>
            <input id="code" name="code" inputMode="numeric" autoComplete="one-time-code" pattern="\d{6}" maxLength={6} required autoFocus className="field mt-1 tracking-widest" />
            <FieldError k="code" />
          </div>
          <button className="btn btn-primary w-full" disabled={busy}>{busy ? "Please wait…" : "Verify"}</button>
        </form>
      )}
    </main>
  );
}
