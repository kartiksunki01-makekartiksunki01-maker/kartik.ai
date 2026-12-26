"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { PasswordField } from "@/components/PasswordField";
import { postJSON } from "@/lib/client";

export function AccountForm({ name, email, emailMode }: { name: string; email: string; emailMode: string }) {
  const router = useRouter();
  const [f, setF] = useState({ name, email, current: "", next: "" });
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setMsg(null);
    if (!f.current) return setMsg({ ok: false, text: "Enter your current password to save changes." });
    if (f.next && (f.next.length < 8 || !/[A-Za-z]/.test(f.next) || !/\d/.test(f.next))) return setMsg({ ok: false, text: "New password needs 8+ characters with letters and numbers." });
    setBusy(true);
    const r = await postJSON("/api/account", { name: f.name, email: f.email, current_password: f.current, new_password: f.next });
    setBusy(false);
    if (!r.ok) return setMsg({ ok: false, text: r.message || "Could not save." });
    setF((p) => ({ ...p, current: "", next: "" }));
    setMsg({ ok: true, text: "Changes saved." });
    router.refresh();
  }
  return (
    <form onSubmit={submit} className="space-y-4" noValidate>
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="field"><label htmlFor="a-name">Full name</label>
          <input id="a-name" className="input" value={f.name} maxLength={80} onChange={(e) => setF({ ...f, name: e.target.value })} /></div>
        <div className="field"><label htmlFor="a-email">Email address {emailMode === "optional" && <span className="font-normal text-dusk">(optional)</span>}</label>
          <input id="a-email" className="input" type="email" value={f.email} maxLength={120} onChange={(e) => setF({ ...f, email: e.target.value })} /></div>
      </div>
      <PasswordField label="New password (leave empty to keep the current one)" name="new" autoComplete="new-password" value={f.next} onChange={(v) => setF({ ...f, next: v })} minLength={0} />
      <PasswordField label="Current password" name="current" autoComplete="current-password" value={f.current} onChange={(v) => setF({ ...f, current: v })} minLength={1} />
      <p className="text-xs text-dusk">Your mobile number is your login and can’t be changed here. Contact support to change it.</p>
      {msg && <p className={`text-sm ${msg.ok ? "text-ok" : "text-bad"}`} role="status">{msg.text}</p>}
      <button type="submit" className="btn btn-gold" disabled={busy}>{busy ? <><span className="spinner" /> Saving…</> : "Save changes"}</button>
    </form>
  );
}
