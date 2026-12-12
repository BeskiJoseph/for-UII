"use client";

import { useState } from "react";
import { ROLE_DESCRIPTION, ROLE_LABEL, STAFF_ROLES, type StaffRole } from "@magicalmails/configuration";
import { Chips } from "@/components/Chips";
import { ConfirmDialog } from "@/components/Dialogs";
import { PageTitle, Shell } from "@/components/Shell";
import { useLoad } from "@/components/useLoad";
import { api, ApiError, when } from "@/lib/api";
import { useSession } from "@/lib/session";

type User = {
  id: string; name: string; email: string; role: StaffRole; active: boolean;
  mfaEnabled: boolean; mustChangePassword: boolean; createdAt: string;
};

type View = "ALL" | "ACTIVE" | "INVITED" | "NO_TWO_STEP" | "DISABLED";

const isInvited = (u: User) => u.active && u.mustChangePassword;
const lacksTwoStep = (u: User) => u.active && !u.mustChangePassword && !u.mfaEnabled;
const matches = (u: User, v: View) =>
  v === "ALL" ? true : v === "ACTIVE" ? u.active : v === "INVITED" ? isInvited(u) : v === "NO_TWO_STEP" ? lacksTwoStep(u) : !u.active;

type Pending = { kind: "password" | "twostep" | "disable"; user: User };

export default function TeamPage() {
  const { me } = useSession();

  const { data, error, reload } = useLoad<User[]>("/admin/users");
  const [view, setView] = useState<View>("ALL");
  const [roleFilter, setRoleFilter] = useState("");
  const [search, setSearch] = useState("");
  const [secret, setSecret] = useState<{ who: string; password: string } | null>(null);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [fields, setFields] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState("");
  const [pending, setPending] = useState<Pending | null>(null);
  const [busy, setBusy] = useState(false);
  const [dialogError, setDialogError] = useState("");

  const needle = search.trim().toLowerCase();
  const visible = data
    ? data.filter((u) =>
        matches(u, view) &&
        (!roleFilter || u.role === roleFilter) &&
        (!needle || u.name.toLowerCase().includes(needle) || u.email.toLowerCase().includes(needle)))
    : null;
  const count = (v: View) => (data ? data.filter((u) => matches(u, v)).length : undefined);

  async function create(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const f = new FormData(form);
    setFormError("");
    setFields({});
    try {
      const r = await api<{ email: string; temporaryPassword: string }>("POST", "/admin/users", {
        name: f.get("name"), email: f.get("email"), role: f.get("role"),
      });
      setSecret({ who: r.email, password: r.temporaryPassword });
      form.reset();
      await reload();
    } catch (err) {
      if (err instanceof ApiError) { setFormError(err.message); setFields(err.fields); }
    }
  }

  async function act(fn: () => Promise<unknown>, done: string) {
    setMsg(null);
    try { await fn(); setMsg({ ok: true, text: done }); await reload(); }
    catch (err) { setMsg({ ok: false, text: err instanceof ApiError ? err.message : "Something went wrong." }); }
  }

  async function changeRole(u: User, role: StaffRole) {
    await act(
      () => api("PATCH", `/admin/users/${u.id}`, { role }),
      "Role updated. They have been signed out so it takes effect.",
    );
  }

  async function confirmPending() {
    if (!pending) return;
    const { kind, user } = pending;
    setBusy(true);
    setDialogError("");
    try {
      if (kind === "password") {
        const r = await api<{ temporaryPassword: string }>("POST", `/admin/users/${user.id}/reset-password`, {});
        setSecret({ who: user.email, password: r.temporaryPassword });
        setMsg({ ok: true, text: "Password reset." });
      } else if (kind === "twostep") {
        await api("POST", `/admin/users/${user.id}/reset-mfa`, {});
        setMsg({ ok: true, text: "Two-step verification reset." });
      } else {
        await api("PATCH", `/admin/users/${user.id}`, { active: false });
        setMsg({ ok: true, text: "Account disabled. They have been signed out." });
      }
      setPending(null);
      await reload();
    } catch (err) {
      setDialogError(err instanceof ApiError ? err.message : "Something went wrong.");
    } finally {
      setBusy(false);
    }
  }

  const noTwoStep = data ? data.filter(lacksTwoStep).length : 0;

  return (
    <Shell admin>
      <PageTitle title="Team" />
      <p className="mb-4 max-w-2xl text-sm text-muted">
        Add team members, set their role, and look after their accounts. Changing a role signs the person out so it takes effect straight away. You cannot change your own role.
      </p>

      {secret && (
        <div role="status" className="card mb-6 border-2 p-5" style={{ borderColor: "var(--color-warning)" }}>
          <p className="font-semibold">Temporary password for {secret.who}</p>
          <p className="mt-1 break-all font-mono text-lg">{secret.password}</p>
          <p className="mt-1 text-sm text-muted">Copy it now and send it privately. It is shown once and cannot be recovered. They must choose their own password and set up two-step verification at first sign-in.</p>
          <button className="btn btn-secondary btn-sm mt-3" onClick={() => setSecret(null)}>I have copied it</button>
        </div>
      )}

      <form onSubmit={create} className="card mb-8 grid max-w-3xl gap-4 p-5 sm:grid-cols-4" noValidate>
        <h2 className="text-lg font-semibold sm:col-span-4">Add a team member</h2>
        {formError && <p role="alert" className="text-sm sm:col-span-4" style={{ color: "var(--color-error)" }}>{formError}</p>}
        <div><label htmlFor="n" className="text-sm font-medium">Name</label><input id="n" name="name" className="field mt-1" required />{fields.name && <p className="text-sm" style={{ color: "var(--color-error)" }}>{fields.name}</p>}</div>
        <div><label htmlFor="e" className="text-sm font-medium">Email</label><input id="e" name="email" type="email" className="field mt-1" required />{fields.email && <p className="text-sm" style={{ color: "var(--color-error)" }}>{fields.email}</p>}</div>
        <div>
          <label htmlFor="r" className="text-sm font-medium">Role</label>
          <select id="r" name="role" className="field mt-1" defaultValue="DESIGNER">
            {STAFF_ROLES.map((r) => <option key={r} value={r}>{ROLE_LABEL[r]}</option>)}
          </select>
        </div>
        <div className="flex items-end"><button className="btn btn-primary w-full">Create</button></div>
        <p className="text-xs text-muted sm:col-span-4">They receive a temporary password and set up two-step verification at first sign-in.</p>
      </form>

      {noTwoStep > 0 && (
        <p role="status" className="mb-4 rounded-[var(--radius-sm)] border border-border bg-surface p-3 text-sm" style={{ color: "var(--color-warning)" }}>
          {noTwoStep} active {noTwoStep === 1 ? "person has" : "people have"} not set up two-step verification.
        </p>
      )}

      {msg && <p role={msg.ok ? "status" : "alert"} className="mb-3 text-sm" style={{ color: msg.ok ? "var(--color-success)" : "var(--color-error)" }}>{msg.text}</p>}
      {error && <p role="alert" style={{ color: "var(--color-error)" }}>{error}</p>}

      <Chips<View>
        label="Show"
        primary
        value={view}
        onChange={setView}
        options={[
          { value: "ALL", label: "Everyone", count: count("ALL") },
          { value: "ACTIVE", label: "Active", count: count("ACTIVE") },
          { value: "INVITED", label: "Invited", count: count("INVITED") },
          { value: "NO_TWO_STEP", label: "No two-step", count: count("NO_TWO_STEP") },
          { value: "DISABLED", label: "Disabled", count: count("DISABLED") },
        ]}
      />
      <div className="mb-4 flex flex-wrap items-end gap-2 sm:gap-3">
        <label className="min-w-[150px] flex-1 text-sm">Search
          <input type="search" className="field mt-1 !min-h-[38px] !py-1 text-sm" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Name or email" />
        </label>
        <label className="text-sm">Role
          <select className="field mt-1 !w-auto !min-h-[38px] !py-1 text-sm" value={roleFilter} onChange={(e) => setRoleFilter(e.target.value)}>
            <option value="">All roles</option>
            {STAFF_ROLES.map((r) => <option key={r} value={r}>{ROLE_LABEL[r]}</option>)}
          </select>
        </label>
      </div>

      {visible && visible.length === 0 && <p className="text-muted" role="status">Nobody matches.</p>}
      {visible && visible.length > 0 && (
        <div className="table-wrap">
          <table className="table">
            <thead><tr><th>Name</th><th>Role</th><th>Two-step</th><th>Status</th><th>Added</th><th><span className="sr-only">Actions</span></th></tr></thead>
            <tbody>
              {visible.map((u) => {
                const isSelf = u.id === me?.user.id;
                return (
                  <tr key={u.id}>
                    <td><span className="font-semibold">{u.name}</span>{isSelf && <span className="ml-1 text-xs text-muted">(you)</span>}<br /><span className="text-xs text-muted">{u.email}</span></td>
                    <td>
                      {isSelf ? (
                        ROLE_LABEL[u.role]
                      ) : (
                        <select className="field !w-auto !py-1 text-sm" value={u.role} aria-label={`Role for ${u.name}`} title={ROLE_DESCRIPTION[u.role]} onChange={(e) => void changeRole(u, e.target.value as StaffRole)}>
                          {STAFF_ROLES.map((r) => <option key={r} value={r}>{ROLE_LABEL[r]}</option>)}
                        </select>
                      )}
                    </td>
                    <td>{u.mfaEnabled ? "On" : isInvited(u) ? <span className="text-muted">At first sign-in</span> : <span style={{ color: "var(--color-warning)" }}>Not set up</span>}</td>
                    <td>{u.active ? (u.mustChangePassword ? "Invited" : "Active") : <span style={{ color: "var(--color-error)" }}>Disabled</span>}</td>
                    <td className="whitespace-nowrap text-muted">{when(u.createdAt)}</td>
                    <td>
                      {!isSelf && (
                        <div className="flex flex-wrap gap-2">
                          <button className="btn btn-secondary btn-sm" onClick={() => { setDialogError(""); setPending({ kind: "password", user: u }); }}>Reset password</button>
                          <button className="btn btn-secondary btn-sm" onClick={() => { setDialogError(""); setPending({ kind: "twostep", user: u }); }}>Reset two-step</button>
                          {u.active
                            ? <button className="btn btn-danger btn-sm" onClick={() => { setDialogError(""); setPending({ kind: "disable", user: u }); }}>Disable</button>
                            : <button className="btn btn-secondary btn-sm" onClick={() => void act(() => api("PATCH", `/admin/users/${u.id}`, { active: true }), "Account enabled.")}>Enable</button>}
                        </div>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      <ConfirmDialog
        open={pending !== null}
        title={
          pending?.kind === "password" ? `Reset password for ${pending.user.name}?`
          : pending?.kind === "twostep" ? `Reset two-step verification for ${pending.user.name}?`
          : `Disable ${pending?.user.name}'s account?`
        }
        confirmLabel={pending?.kind === "disable" ? "Disable account" : "Reset"}
        danger={pending?.kind === "disable"}
        busy={busy}
        error={dialogError}
        onClose={() => setPending(null)}
        onConfirm={confirmPending}
      >
        {pending?.kind === "password" && "They get a new temporary password and are signed out everywhere."}
        {pending?.kind === "twostep" && "They are signed out and set up two-step verification again at their next sign-in."}
        {pending?.kind === "disable" && "They are signed out immediately and cannot sign in until you enable the account again."}
      </ConfirmDialog>
    </Shell>
  );
}
