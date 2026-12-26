import Link from "next/link";
import type { Metadata } from "next";
import { PageIntro } from "@/components/ui";
import { PREMIUM_SKILLS } from "@/lib/content";
import { getConfig } from "@/lib/config";

export const metadata: Metadata = { title: "Pricing" };

export default async function PricingPage() {
  const cfg = await getConfig();
  return (
    <div className="wrap">
      <PageIntro title="Simple pricing">Use the free tools as much as you like. Pay only if you want Premium skills.</PageIntro>
      <div className="grid gap-6 lg:grid-cols-2">
        <section className="glass-quiet flex flex-col p-7 md:p-9" aria-labelledby="free-plan">
          <h2 id="free-plan" className="text-3xl">Free</h2>
          <p className="mt-2 font-display text-5xl font-semibold text-ivory">₹0</p>
          <p className="mt-2 text-mist">No account and no payment.</p>
          <ul className="mt-6 flex-1 space-y-3 text-ivory">
            <li>AI agent creation</li>
            <li>AI video editing</li>
            <li>Video generation for coding and workflows</li>
            <li className="text-sm text-gold-300">No separate AI-video subscription required.</li>
          </ul>
          <Link href="/tools" className="btn btn-line mt-8 self-start">Open free tools</Link>
        </section>
        <section className="glass flex flex-col p-7 md:p-9" style={{ borderColor: "rgba(220,189,114,0.35)" }} aria-labelledby="paid-plan">
          <div className="flex items-center justify-between">
            <h2 id="paid-plan" className="text-3xl">Premium</h2>
            <span className="chip chip-gold">Monthly</span>
          </div>
          <p className="mt-2 font-display text-5xl font-semibold"><span className="gold-text">₹{cfg.plan.price_inr}</span><span className="ml-2 font-sans text-lg font-medium text-mist">/ month</span></p>
          <p className="mt-2 text-mist">Everything in Free, plus five Premium skills.</p>
          <ul className="mt-6 flex-1 space-y-3">
            {PREMIUM_SKILLS.map((s, i) => (
              <li key={s.key} className="flex gap-3">
                <span className="w-16 shrink-0 text-sm font-semibold text-gold-400">Skill {String(i + 1).padStart(2, "0")}</span>
                <span className="text-ivory">{s.title}</span>
              </li>
            ))}
          </ul>
          <Link href="/register?plan=premium" className="btn btn-gold mt-8">Choose Premium</Link>
          <p className="mt-4 text-sm text-dusk">
            You create an account, pay ₹{cfg.plan.price_inr} by UPI to {cfg.plan.upi_id}, and Premium switches on once the payment is verified. Access lasts 30 days per payment.
          </p>
        </section>
      </div>
    </div>
  );
}
