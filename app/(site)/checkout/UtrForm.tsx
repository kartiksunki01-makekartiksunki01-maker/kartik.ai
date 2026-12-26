"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { postJSON } from "@/lib/client";

export function UtrForm({ current, disabled }: { current: string; disabled?: boolean }) {
  const router = useRouter();
  const [utr, setUtr] = useState(current);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    const digits = utr.replace(/\D/g, "");
    if (!/^\d{12}$/.test(digits)) return setError("The UPI reference must be exactly 12 digits.");
    setBusy(true);
    const r = await postJSON("/api/payment", { upi_ref: digits });
    setBusy(false);
    if (!r.ok) return setError(r.message || "Could not save the reference.");
    router.push("/payment-status?submitted=1");
    router.refresh();
  }
  return (
    <form onSubmit={submit} className="space-y-3" noValidate>
      <div className="field">
        <label htmlFor="utr">12-digit UPI reference (UTR)</label>
        <input id="utr" className="input kbd-code tracking-wider" inputMode="numeric" autoComplete="off" placeholder="e.g. 412345678901"
          value={utr} maxLength={16} onChange={(e) => setUtr(e.target.value)} aria-invalid={!!error || undefined} disabled={disabled} />
      </div>
      {error && <p className="text-sm text-bad" role="alert">{error}</p>}
      <button type="submit" className="btn btn-blue w-full" disabled={busy || disabled}>
        {busy ? <><span className="spinner" /> Sending…</> : current ? "Update reference" : "Submit for verification"}
      </button>
    </form>
  );
}
