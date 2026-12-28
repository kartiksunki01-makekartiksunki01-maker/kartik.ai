"use client";
import Link from "next/link";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { PasswordField } from "@/components/PasswordField";
import { postJSON } from "@/lib/client";

export function LoginForm({ next }: { next: string }) {
  const router = useRouter();
  const [id, setId] = useState("");
  const [pw, setPw] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    if (!id.trim() || !pw) return setError("Enter your mobile, email or User ID, and your password.");
    setBusy(true);
    const r = await postJSON("/api/auth/login", { identifier: id, password: pw });
    setBusy(false);
    if (!r.ok) return setError(r.message || "Login failed.");
    router.replace(next);
    router.refresh();
  }

  return (
    <form onSubmit={submit} className="space-y-4" noValidate>
      <div className="field">
        <label htmlFor="l-id">Mobile number, email or User ID</label>
        <input id="l-id" className="input" autoComplete="username" value={id} maxLength={120} onChange={(e) => setId(e.target.value)} required />
      </div>
      <PasswordField label="Password" name="password" autoComplete="current-password" value={pw} onChange={setPw} minLength={1} />
      {error && <p className="rounded-lg border border-bad/30 bg-bad/10 px-3 py-2 text-sm text-[#ffd6d0]" role="alert">{error}</p>}
      <button type="submit" className="btn btn-gold w-full" disabled={busy}>
        {busy ? <><span className="spinner" /> Logging in…</> : "Log in"}
      </button>
      <p className="text-center text-sm">
        <Link href="/forgot" className="font-semibold text-gold-300 hover:text-gold-200">Forgot password?</Link>
      </p>
    </form>
  );
}
