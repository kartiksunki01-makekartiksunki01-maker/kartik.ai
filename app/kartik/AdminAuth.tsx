"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { PasswordField } from "@/components/PasswordField";
import { postJSON } from "@/lib/client";

export function AdminAuth({ hasAdmin }: { hasAdmin: boolean }) {
  const router = useRouter();
  const [mode] = useState<"login" | "setup">(hasAdmin ? "login" : "setup");
  const [f, setF] = useState({ code: "", username: "", password: "", confirm: "" });
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    if (mode === "setup") {
      if (!f.code.trim()) return setError("Enter the one-time setup code.");
      if (f.password.length < 10 || !/[A-Za-z]/.test(f.password) || !/\d/.test(f.password)) return setError("Admin password needs 10+ characters with letters and numbers.");
      if (f.password !== f.confirm) return setError("Passwords don’t match.");
    }
    setBusy(true);
    const r = await postJSON("/api/admin", { action: mode, code: f.code, username: f.username, password: f.password });
    setBusy(false);
    if (!r.ok) return setError(r.message || "Failed.");
    router.refresh();
  }

  return (
    <div className="wrap flex justify-center py-16 md:py-24">
      <div className="w-full max-w-md">
        <h1 className="text-center text-4xl">{mode === "setup" ? "Create the admin account" : "Admin login"}</h1>
        <p className="mt-3 text-center text-mist">
          {mode === "setup" ? "This works once. Use the one-time setup code you were given, then choose your own username and password." : "Only the site owner can sign in here."}
        </p>
        <form onSubmit={submit} className="glass mt-8 space-y-4 p-6 sm:p-7" noValidate>
          {mode === "setup" && (
            <div className="field"><label htmlFor="ad-code">One-time setup code</label>
              <input id="ad-code" className="input kbd-code" autoComplete="off" value={f.code} maxLength={100} onChange={(e) => setF({ ...f, code: e.target.value })} /></div>
          )}
          <div className="field"><label htmlFor="ad-user">Username</label>
            <input id="ad-user" className="input" autoComplete="username" value={f.username} maxLength={32} onChange={(e) => setF({ ...f, username: e.target.value.toLowerCase() })} />
            {mode === "setup" && <p className="mt-1.5 text-xs text-dusk">3–32 lowercase letters, numbers, dot, dash or underscore.</p>}</div>
          <PasswordField label="Password" name="password" autoComplete={mode === "setup" ? "new-password" : "current-password"} value={f.password} onChange={(v) => setF({ ...f, password: v })} minLength={mode === "setup" ? 10 : 1} hint={mode === "setup" ? "At least 10 characters with letters and numbers." : undefined} />
          {mode === "setup" && <PasswordField label="Confirm password" name="confirm" autoComplete="new-password" value={f.confirm} onChange={(v) => setF({ ...f, confirm: v })} minLength={10} />}
          {error && <p className="rounded-lg border border-bad/30 bg-bad/10 px-3 py-2 text-sm text-[#ffd6d0]" role="alert">{error}</p>}
          <button type="submit" className="btn btn-gold w-full" disabled={busy}>{busy ? <><span className="spinner" /> Please wait…</> : mode === "setup" ? "Create admin account" : "Log in"}</button>
        </form>
      </div>
    </div>
  );
}
