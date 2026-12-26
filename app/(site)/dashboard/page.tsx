import Link from "next/link";
import { redirect } from "next/navigation";
import type { Metadata } from "next";
import { LogoutButton } from "@/components/LogoutButton";
import { CopyButton } from "@/components/CopyButton";
import { Notice, StatusChip } from "@/components/ui";
import { AccountForm } from "./AccountForm";
import { PREMIUM_SKILLS } from "@/lib/content";
import { getConfig } from "@/lib/config";
import { fmtDate, fmtDateTime } from "@/lib/format";
import { getMe } from "@/lib/session";

export const metadata: Metadata = { title: "My dashboard" };

export default async function DashboardPage() {
  const me = await getMe();
  if (!me) redirect("/login?next=/dashboard");
  const cfg = await getConfig();
  const { member: m, subscription: s } = me;
  const open = me.payments.find((p) => p.status === "pending");
  const subLabel = me.premium ? "active" : s.status === "active" ? "expired" : s.status;

  return (
    <div className="wrap py-12 md:py-16">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-mist">Welcome back,</p>
          <h1 className="text-[2.4rem] md:text-5xl">{m.full_name}</h1>
        </div>
        <LogoutButton />
      </div>

      {!me.premium && s.status !== "suspended" && (
        <div className="mt-6">
          <Notice tone={open?.upi_ref ? "info" : "warn"}>
            {open?.upi_ref
              ? "Your payment reference is being verified. Premium unlocks as soon as it’s confirmed."
              : <>Premium is not active yet. <Link href="/checkout" className="font-semibold underline">Pay ₹{s.amount_inr} with UPI</Link> to unlock it.</>}
          </Notice>
        </div>
      )}
      {s.status === "suspended" && <div className="mt-6"><Notice tone="bad">This account is suspended. Contact support for help.</Notice></div>}

      <div className="mt-8 grid gap-6 lg:grid-cols-3">
        <section className="glass p-6 lg:col-span-2" aria-labelledby="acct-h">
          <h2 id="acct-h" className="font-sans text-sm font-semibold text-mist">Your account</h2>
          <dl className="mt-4 grid gap-5 sm:grid-cols-2">
            <div>
              <dt className="text-sm text-dusk">User ID</dt>
              <dd className="mt-1 flex items-center gap-2"><span className="kbd-code text-lg text-gold-200">{m.user_code}</span><CopyButton text={m.user_code} /></dd>
            </div>
            <div><dt className="text-sm text-dusk">Mobile number</dt><dd className="mt-1 text-ivory">+91 {m.mobile}</dd></div>
            <div><dt className="text-sm text-dusk">Email address</dt><dd className="mt-1 text-ivory">{m.email || "Not added"}</dd></div>
            <div><dt className="text-sm text-dusk">Member since</dt><dd className="mt-1 text-ivory">{fmtDate(m.created_at)}</dd></div>
          </dl>
        </section>
        <section className="glass p-6" aria-labelledby="sub-h" style={me.premium ? { borderColor: "rgba(220,189,114,0.35)" } : undefined}>
          <div className="flex items-center justify-between">
            <h2 id="sub-h" className="font-sans text-sm font-semibold text-mist">Subscription</h2>
            <StatusChip status={subLabel} />
          </div>
          <p className="mt-3 text-xl text-ivory">Premium, ₹{s.amount_inr} / month</p>
          <dl className="mt-4 space-y-2 text-sm">
            <div className="flex justify-between"><dt className="text-dusk">Started</dt><dd className="text-ivory">{fmtDate(s.start_at)}</dd></div>
            <div className="flex justify-between"><dt className="text-dusk">{me.premium ? "Next renewal" : "Ended"}</dt><dd className="text-ivory">{fmtDate(s.end_at)}</dd></div>
          </dl>
          <Link href="/checkout" className="btn btn-gold btn-sm mt-5 w-full">{me.premium ? "Renew early" : "Pay with UPI"}</Link>
        </section>
      </div>

      <section className="mt-10" aria-labelledby="skills-h">
        <div className="flex items-end justify-between">
          <h2 id="skills-h" className="text-3xl">Premium skills</h2>
          <Link href="/premium" className="text-sm font-semibold text-gold-300">Open Premium</Link>
        </div>
        <ul className="mt-5 grid gap-3 md:grid-cols-5">
          {PREMIUM_SKILLS.map((sk, i) => (
            <li key={sk.key} className="glass-quiet p-4">
              <span className="text-xs font-semibold text-gold-400">Skill {String(i + 1).padStart(2, "0")}</span>
              <p className="mt-1 font-semibold text-ivory">{sk.title}</p>
              <p className={`mt-2 text-xs ${me.premium ? "text-ok" : "text-dusk"}`}>{me.premium ? "Unlocked" : "Locked"}</p>
            </li>
          ))}
        </ul>
      </section>

      <section className="mt-10" aria-labelledby="pay-h">
        <h2 id="pay-h" className="text-3xl">Payment history</h2>
        {me.payments.length === 0 ? (
          <p className="mt-4 text-mist">No payments yet.</p>
        ) : (
          <div className="glass-quiet mt-5 overflow-x-auto">
            <table className="w-full min-w-[560px] text-left text-sm">
              <thead className="text-dusk"><tr><th className="p-4 font-medium">Date</th><th className="p-4 font-medium">Amount</th><th className="p-4 font-medium">UPI reference</th><th className="p-4 font-medium">Status</th></tr></thead>
              <tbody className="divide-y divide-line/70">
                {me.payments.map((p) => (
                  <tr key={p.id}>
                    <td className="p-4 text-ivory">{fmtDateTime(p.submitted_at || p.created_at)}</td>
                    <td className="p-4 text-ivory">₹{p.amount_inr}</td>
                    <td className="kbd-code p-4 text-ivory">{p.upi_ref || "—"}</td>
                    <td className="p-4"><StatusChip status={p.status === "pending" && p.upi_ref ? "review" : p.status} />{p.note && <p className="mt-1 text-xs text-dusk">{p.note}</p>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="mt-10 max-w-2xl" aria-labelledby="settings-h">
        <h2 id="settings-h" className="text-3xl">Account settings</h2>
        <div className="glass mt-5 p-6"><AccountForm name={m.full_name} email={m.email || ""} emailMode={cfg.email_mode} /></div>
      </section>
    </div>
  );
}
