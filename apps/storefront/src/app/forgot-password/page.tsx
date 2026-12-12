"use client";

import { useState } from "react";
import Link from "next/link";
import { Breadcrumbs } from "@/components/catalogue/Breadcrumbs";

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [submitted, setSubmitted] = useState(false);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (email.trim()) {
      setSubmitted(true);
    }
  };

  return (
    <div className="min-h-screen bg-[#fbf5ee] text-[#1e232e] py-14 px-4">
      <div className="mx-auto max-w-md">
        <Breadcrumbs items={[{ label: "Sign in", href: "/login" }, { label: "Reset Password" }]} />

        <div className="mt-8 rounded-2xl border border-[#ece2d8] bg-[#fffcf8] p-7 shadow-sm">
          <h1 className="font-heading text-2xl sm:text-3xl font-bold tracking-tight text-[#1a1f2c]">
            Reset Your Password
          </h1>
          <p className="mt-2 text-xs sm:text-sm text-[#666d7c]">
            Enter the email address associated with your account, and we will send you instructions to reset your password.
          </p>

          {submitted ? (
            <div className="mt-6 rounded-xl bg-[#e8f1ec] p-4 text-xs sm:text-sm text-[#2f5c42]">
              <p className="font-bold">✓ Password reset email sent!</p>
              <p className="mt-1">
                If an account exists for <strong>{email}</strong>, check your inbox for instructions.
              </p>
              <div className="mt-4">
                <Link
                  href="/login"
                  className="inline-block rounded-full bg-[#2f5c42] px-5 py-2 text-xs font-bold text-white hover:bg-[#234732]"
                >
                  Return to Sign In
                </Link>
              </div>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="mt-6 space-y-4">
              <div>
                <label className="text-xs font-bold uppercase tracking-wider text-[#79808f]">
                  Email Address
                </label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="name@example.com"
                  className="mt-1.5 w-full rounded-xl border border-[#d5cac0] bg-white px-3.5 py-2.5 text-sm focus:border-[#b55233] focus:outline-none"
                />
              </div>

              <button
                type="submit"
                className="w-full rounded-full bg-[#b55233] py-3 px-6 text-sm font-bold text-white shadow-xs transition-transform hover:scale-[1.02] active:scale-[0.98]"
              >
                Send Reset Link
              </button>

              <div className="text-center pt-2">
                <Link href="/login" className="text-xs font-semibold text-[#b55233] hover:underline">
                  ← Back to Sign In
                </Link>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
