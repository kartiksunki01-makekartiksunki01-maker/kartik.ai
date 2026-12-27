import Link from "next/link";
import { AppDownload } from "@/components/AppDownload";
import { HeroDemo } from "@/components/HeroDemo";
import { PREMIUM_SKILLS } from "@/lib/content";

export default function Home() {
  return (
    <>
      <section className="wrap grid items-center gap-12 pb-20 pt-14 lg:grid-cols-[1.05fr_1fr] lg:pt-24">
        <div>
          <h1 className="text-[2.75rem] leading-[1.02] sm:text-[3.6rem] lg:text-[4.1rem]">
            AI tools you can open and use today.
          </h1>
          <p className="mt-6 max-w-xl text-lg text-mist">
            Build AI agents, edit videos and turn code into videos — free, with no account. When you want to go further,
            Premium skills cost ₹59 a month.
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Link href="/tools" className="btn btn-gold">Open free tools</Link>
            <Link href="/pricing" className="btn btn-line">See Premium</Link>
            <AppDownload className="btn btn-line" />
          </div>
          <p className="mt-6 text-sm text-dusk">Free tools need no sign-up. Premium is paid by UPI and switched on after verification.</p>
        </div>
        <figure className="relative">
          <div className="glass p-2.5 shadow-[0_40px_80px_-40px_rgba(201,162,74,0.35)]" style={{ borderColor: "rgba(220,189,114,0.28)" }}>
            <HeroDemo />
          </div>
          <figcaption className="mt-3 text-sm text-dusk">
            This is the free code video generator, running live in your browser.
          </figcaption>
        </figure>
      </section>

      <section className="wrap" aria-labelledby="free-heading">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <h2 id="free-heading" className="text-3xl md:text-[2.5rem]">Free tools</h2>
          <Link href="/tools" className="text-sm font-semibold text-gold-300 hover:text-gold-200">All free tools</Link>
        </div>
        <div className="mt-8 grid gap-5 lg:grid-cols-[1.25fr_1fr]">
          <Link href="/tools/video-generation" className="glass group flex flex-col justify-between p-7 transition-colors hover:border-gold-500/50 md:p-9">
            <div>
              <span className="chip chip-free">Free</span>
              <h3 className="mt-5 text-[1.9rem]">Video generation for coding and workflows</h3>
              <p className="mt-3 max-w-md text-mist">
                Paste code or list your steps and get a typed-out code video or an animated workflow, ready for YouTube, Shorts or Reels.
              </p>
            </div>
            <p className="mt-8 text-sm font-semibold text-gold-300">No separate AI-video subscription required.</p>
          </Link>
          <div className="grid gap-5">
            <Link href="/tools/agent-builder" className="glass-quiet group p-6 transition-colors hover:border-gold-500/40">
              <span className="chip chip-free">Free</span>
              <h3 className="mt-4 text-2xl">AI agent creation</h3>
              <p className="mt-2 text-mist">Design an agent’s job, tools, steps and rules, then copy its prompt into Claude, ChatGPT or Gemini.</p>
            </Link>
            <Link href="/tools/video-editor" className="glass-quiet group p-6 transition-colors hover:border-gold-500/40">
              <span className="chip chip-free">Free</span>
              <h3 className="mt-4 text-2xl">AI video editing</h3>
              <p className="mt-2 text-mist">Trim, reframe for Reels, auto-enhance colour, add text and export — all on your device.</p>
            </Link>
          </div>
        </div>
      </section>

      <section className="wrap mt-24 grid gap-10 lg:grid-cols-[0.9fr_1.1fr]" aria-labelledby="premium-heading">
        <div>
          <h2 id="premium-heading" className="text-3xl md:text-[2.5rem]">Premium skills</h2>
          <p className="mt-4 max-w-md text-mist">Five learning tracks with downloadable course files, from advanced video work to a roadmap towards Super Intelligence.</p>
          <p className="mt-8 font-display text-6xl font-semibold"><span className="gold-text">₹59</span><span className="ml-2 font-sans text-lg font-medium text-mist">per month</span></p>
          <Link href="/register" className="btn btn-gold mt-6">Choose Premium</Link>
        </div>
        <ul className="divide-y divide-line/80 border-y border-line/80">
          {PREMIUM_SKILLS.map((s, i) => (
            <li key={s.key} className="grid grid-cols-[4.5rem_1fr] gap-4 py-5">
              <span className="pt-1 text-sm font-semibold text-gold-400">Skill {String(i + 1).padStart(2, "0")}</span>
              <div>
                <h3 className="font-sans text-lg font-semibold text-ivory">{s.title}</h3>
                <p className="mt-1 text-mist">{s.summary}</p>
              </div>
            </li>
          ))}
        </ul>
      </section>

      <section className="wrap mt-24" aria-labelledby="how-heading">
        <h2 id="how-heading" className="text-3xl md:text-[2.5rem]">How Premium works</h2>
        <ol className="mt-8 grid gap-4 md:grid-cols-5">
          {[
            ["Choose the plan", "Pick Premium at ₹59 a month."],
            ["Create your account", "Name, mobile, email and a password. You get a unique User ID."],
            ["Pay with UPI", "Pay ₹59 from any UPI app and enter the 12-digit UTR."],
            ["We verify", "The admin checks the payment against the bank record."],
            ["Skills unlock", "Premium skills open in your dashboard for 30 days."],
          ].map(([t, d], i) => (
            <li key={t} className="glass-quiet p-5">
              <span className="font-display text-2xl text-gold-400">{i + 1}</span>
              <h3 className="mt-2 font-sans text-base font-semibold text-ivory">{t}</h3>
              <p className="mt-1 text-sm text-mist">{d}</p>
            </li>
          ))}
        </ol>
      </section>
    </>
  );
}
