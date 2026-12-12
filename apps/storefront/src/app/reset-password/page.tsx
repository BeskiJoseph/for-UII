"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Breadcrumbs } from "@/components/catalogue/Breadcrumbs";

export default function ResetPasswordPage() {
  const router = useRouter();
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [success, setSuccess] = useState(false);
  const [error, setError] = useState("");

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError("");

    if (password.length < 8) {
      setError("Password must be at least 8 characters.");
      return;
    }

    if (password !== confirmPassword) {
      setError("Passwords do not match.");
      return;
    }

    setSuccess(true);
    setTimeout(() => {
      router.push("/login");
    }, 1500);
  };

  return (
    <div className="min-h-screen bg-[#fbf5ee] text-[#1e232e] py-14 px-4">
      <div className="mx-auto max-w-md">
        <Breadcrumbs items={[{ label: "Sign in", href: "/login" }, { label: "Create New Password" }]} />

        <div className="mt-8 rounded-2xl border border-[#ece2d8] bg-[#fffcf8] p-7 shadow-sm">
          <h1 className="font-heading text-2xl sm:text-3xl font-bold tracking-tight text-[#1a1f2c]">
            Set New Password
          </h1>
          <p className="mt-2 text-xs sm:text-sm text-[#666d7c]">
            Choose a strong password containing at least 8 characters.
          </p>

          {error && (
            <div className="mt-4 rounded-xl bg-[#fae5e5] p-3 text-xs font-semibold text-[#b53333]">
              {error}
            </div>
          )}

          {success ? (
            <div className="mt-6 rounded-xl bg-[#e8f1ec] p-4 text-xs sm:text-sm text-[#2f5c42]">
              <p className="font-bold">✓ Password successfully reset!</p>
              <p className="mt-1">Redirecting you to sign in...</p>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="mt-6 space-y-4">
              <div>
                <label className="text-xs font-bold uppercase tracking-wider text-[#79808f]">
                  New Password
                </label>
                <input
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="mt-1.5 w-full rounded-xl border border-[#d5cac0] bg-white px-3.5 py-2.5 text-sm focus:border-[#b55233] focus:outline-none"
                />
              </div>

              <div>
                <label className="text-xs font-bold uppercase tracking-wider text-[#79808f]">
                  Confirm New Password
                </label>
                <input
                  type="password"
                  required
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  className="mt-1.5 w-full rounded-xl border border-[#d5cac0] bg-white px-3.5 py-2.5 text-sm focus:border-[#b55233] focus:outline-none"
                />
              </div>

              <button
                type="submit"
                className="w-full rounded-full bg-[#b55233] py-3 px-6 text-sm font-bold text-white shadow-xs transition-transform hover:scale-[1.02] active:scale-[0.98]"
              >
                Save New Password
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
