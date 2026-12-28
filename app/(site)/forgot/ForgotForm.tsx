"use client";
import Link from "next/link";
import { useState } from "react";
import { PasswordField } from "@/components/PasswordField";
import { postJSON } from "@/lib/client";

export function ForgotForm() {
  const [step, setStep] = useState<"ask" | "code" | "done">("ask");
  const [id, setId] = useState("");
  const [code, setCode] = useState("");
  const [pw, setPw] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function call(url: string, body: unknown, next: "code" | "done") {
    setError("");
    setBusy(true);
    const r = await postJSON(url, body);
    setBusy(false);
    if (!r.ok) return setError(r.message || "Something went wrong.");
    setStep(next);
  }

  function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!id.trim()) return setError("Enter your mobile, email or User ID.");
    if (step === "ask") return void call("/api/auth/forgot", { identifier: id }, "code");
    if (code.length !== 6) return setError("Enter the 6-digit code from your email.");
    void call("/api/auth/reset", { identifier: id, code, password: pw }, "done");
  }

  if (step === "done") {
    return (
      <div className="space-y-4 text-center">
        <p className="text-ivory">Your password is changed.</p>
        <Link href="/login" className="btn btn-gold w-full">Log in</Link>
      </div>
    );
  }

  return (
    <form onSubmit={submit} className="space-y-4" noValidate>
      <div className="field">
        <label htmlFor="f-id">Mobile number, email or User ID</label>
        <input id="f-id" className="input" autoComplete="username" value={id} maxLength={120} readOnly={step === "code"} onChange={(e) => setId(e.target.value)} />
      </div>
      {step === "code" && (
        <>
          <p className="rounded-lg border border-line px-3 py-2 text-sm text-mist" role="status">
            If that account has an email address, a code is on its way. Check Spam too. It works for 10 minutes.
          </p>
          <div className="field">
            <label htmlFor="f-code">6-digit code</label>
            <input id="f-code" className="input kbd-code" inputMode="numeric" autoComplete="one-time-code" value={code} maxLength={6} onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))} />
          </div>
          <PasswordField label="New password" name="password" autoComplete="new-password" value={pw} onChange={setPw} hint="At least 8 characters with letters and numbers." />
        </>
      )}
      {error && <p className="rounded-lg border border-bad/30 bg-bad/10 px-3 py-2 text-sm text-[#ffd6d0]" role="alert">{error}</p>}
      <button type="submit" className="btn btn-gold w-full" disabled={busy}>
        {busy ? <><span className="spinner" /> Please wait…</> : step === "ask" ? "Send code" : "Set new password"}
      </button>
      {step === "code" && (
        <button type="button" className="btn btn-line w-full" onClick={() => { setStep("ask"); setCode(""); setError(""); }}>
          Start again
        </button>
      )}
    </form>
  );
}
