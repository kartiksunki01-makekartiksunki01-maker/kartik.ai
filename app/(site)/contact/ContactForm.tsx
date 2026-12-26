"use client";
import { useState } from "react";
import { postJSON } from "@/lib/client";

export function ContactForm() {
  const [f, setF] = useState({ name: "", contact: "", message: "" });
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setMsg(null);
    if (f.name.trim().length < 2 || f.contact.trim().length < 5 || f.message.trim().length < 5) {
      return setMsg({ ok: false, text: "Fill in your name, a phone or email, and a message." });
    }
    setBusy(true);
    const r = await postJSON("/api/contact", f);
    setBusy(false);
    if (!r.ok) return setMsg({ ok: false, text: r.message || "Could not send." });
    setF({ name: "", contact: "", message: "" });
    setMsg({ ok: true, text: "Message sent. We’ll reply on the phone or email you gave." });
  }
  return (
    <form onSubmit={submit} className="space-y-4" noValidate>
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="field"><label htmlFor="c-name">Your name</label>
          <input id="c-name" className="input" autoComplete="name" value={f.name} maxLength={80} onChange={(e) => setF({ ...f, name: e.target.value })} /></div>
        <div className="field"><label htmlFor="c-contact">Phone or email</label>
          <input id="c-contact" className="input" value={f.contact} maxLength={120} onChange={(e) => setF({ ...f, contact: e.target.value })} /></div>
      </div>
      <div className="field"><label htmlFor="c-msg">Message</label>
        <textarea id="c-msg" className="input min-h-[10rem]" value={f.message} maxLength={2000} onChange={(e) => setF({ ...f, message: e.target.value })} /></div>
      {msg && <p className={`text-sm ${msg.ok ? "text-ok" : "text-bad"}`} role="status">{msg.text}</p>}
      <button type="submit" className="btn btn-gold" disabled={busy}>{busy ? <><span className="spinner" /> Sending…</> : "Send message"}</button>
    </form>
  );
}
