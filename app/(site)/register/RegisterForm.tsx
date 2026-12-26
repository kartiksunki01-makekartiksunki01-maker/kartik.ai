"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { PasswordField } from "@/components/PasswordField";
import { postJSON } from "@/lib/client";

export function RegisterForm({ emailMode }: { emailMode: "optional" | "required" }) {
  const router = useRouter();
  const [f, setF] = useState({ name: "", mobile: "", email: "", password: "", confirm: "" });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [serverError, setServerError] = useState("");
  const [busy, setBusy] = useState(false);
  const set = (k: keyof typeof f) => (v: string) => setF((p) => ({ ...p, [k]: v }));

  function validate() {
    const e: Record<string, string> = {};
    if (f.name.trim().length < 2) e.name = "Enter your full name.";
    const digits = f.mobile.replace(/\D/g, "").replace(/^(91|0)(?=\d{10}$)/, "");
    if (!/^[6-9]\d{9}$/.test(digits)) e.mobile = "Enter a valid 10-digit Indian mobile number.";
    if (emailMode === "required" && !f.email.trim()) e.email = "Email address is required.";
    if (f.email.trim() && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(f.email.trim())) e.email = "Enter a valid email address.";
    if (f.password.length < 8 || !/[A-Za-z]/.test(f.password) || !/\d/.test(f.password)) e.password = "Use at least 8 characters with letters and numbers.";
    if (f.confirm !== f.password) e.confirm = "Passwords don’t match.";
    setErrors(e);
    return Object.keys(e).length === 0;
  }

  async function submit(ev: React.FormEvent) {
    ev.preventDefault();
    setServerError("");
    if (!validate()) return;
    setBusy(true);
    const r = await postJSON("/api/auth/register", { name: f.name, mobile: f.mobile, email: f.email, password: f.password, plan: "premium_monthly" });
    setBusy(false);
    if (!r.ok) return setServerError(r.message || "Registration failed.");
    router.replace(`/checkout?welcome=${encodeURIComponent(String(r.user_code || ""))}`);
    router.refresh();
  }

  const err = (k: string) => errors[k] && <p className="mt-1.5 text-xs text-bad" id={`err-${k}`}>{errors[k]}</p>;

  return (
    <form onSubmit={submit} noValidate className="space-y-4">
      <div className="field">
        <label htmlFor="r-name">Full name</label>
        <input id="r-name" className="input" autoComplete="name" value={f.name} maxLength={80} onChange={(e) => set("name")(e.target.value)} aria-invalid={!!errors.name || undefined} aria-describedby="err-name" required />
        {err("name")}
      </div>
      <div className="field">
        <label htmlFor="r-mobile">Mobile number</label>
        <div className="flex">
          <span className="inline-flex items-center rounded-l-xl border border-r-0 border-[#263357] bg-navy-800 px-3 text-sm text-mist">+91</span>
          <input id="r-mobile" className="input rounded-l-none" inputMode="numeric" autoComplete="tel-national" value={f.mobile} maxLength={14} onChange={(e) => set("mobile")(e.target.value)} aria-invalid={!!errors.mobile || undefined} aria-describedby="err-mobile" required />
        </div>
        {err("mobile")}
      </div>
      <div className="field">
        <label htmlFor="r-email">Email address {emailMode === "optional" && <span className="font-normal text-dusk">(optional)</span>}</label>
        <input id="r-email" className="input" type="email" autoComplete="email" value={f.email} maxLength={120} onChange={(e) => set("email")(e.target.value)} aria-invalid={!!errors.email || undefined} aria-describedby="err-email" required={emailMode === "required"} />
        {err("email")}
      </div>
      <div>
        <PasswordField label="Password" name="password" autoComplete="new-password" value={f.password} onChange={set("password")} invalid={!!errors.password} hint="At least 8 characters, with letters and numbers." />
        {err("password")}
      </div>
      <div>
        <PasswordField label="Confirm password" name="confirm" autoComplete="new-password" value={f.confirm} onChange={set("confirm")} invalid={!!errors.confirm} />
        {err("confirm")}
      </div>
      {serverError && <p className="rounded-lg border border-bad/30 bg-bad/10 px-3 py-2 text-sm text-[#ffd6d0]" role="alert">{serverError}</p>}
      <button type="submit" className="btn btn-gold w-full" disabled={busy}>
        {busy ? <><span className="spinner" /> Creating account…</> : "Create account and continue to payment"}
      </button>
      <p className="text-xs text-dusk">By creating an account you agree to the <a href="/terms" className="underline">terms</a> and <a href="/privacy" className="underline">privacy policy</a>.</p>
    </form>
  );
}
