import Link from "next/link";
import type { Metadata } from "next";
import { PageIntro, Notice } from "@/components/ui";
import { PREMIUM_SKILLS } from "@/lib/content";
import { rpc } from "@/lib/db";
import { getMe, MEMBER_COOKIE, readCookie } from "@/lib/session";

export const metadata: Metadata = { title: "Premium skills" };

export default async function PremiumPage() {
  const me = await getMe();
  let courses: Record<string, string> | null = null;
  if (me?.premium) {
    const r = await rpc<{ courses: Record<string, string> }>("shri_premium_content", { p_token: await readCookie(MEMBER_COOKIE) });
    if (r.ok) courses = r.courses;
  }
  const unlocked = Boolean(courses);

  return (
    <div className="wrap">
      <PageIntro title="Premium skills" aside={<span className={`chip ${unlocked ? "chip-ok" : "chip-gold"}`}>{unlocked ? "Unlocked" : "₹59 / month"}</span>}>
        Five skill tracks with downloadable course files. Download them once and learn on your own device, even offline.
      </PageIntro>

      {!me && (
        <div className="mb-8"><Notice tone="warn">Premium skills are for paid members. <Link href="/register?plan=premium" className="font-semibold underline">Choose Premium</Link> or <Link href="/login?next=/premium" className="font-semibold underline">log in</Link>.</Notice></div>
      )}
      {me && !unlocked && (
        <div className="mb-8"><Notice tone="warn">Premium isn’t active on your account yet. <Link href="/payment-status" className="font-semibold underline">Check your payment status</Link>.</Notice></div>
      )}

      <ul className="grid gap-5 md:grid-cols-2">
        {PREMIUM_SKILLS.map((s, i) => {
          const url = courses?.[s.key] || "";
          return (
            <li key={s.key} className={`${unlocked ? "glass" : "glass-quiet"} flex flex-col p-6`}>
              <span className="text-sm font-semibold text-gold-400">Premium Skill {String(i + 1).padStart(2, "0")}</span>
              <h2 className="mt-2 text-[1.7rem]">{s.title}</h2>
              <p className="mt-2 flex-1 text-mist">{s.summary}</p>
              <div className="mt-6">
                {!unlocked ? (
                  <span className="inline-flex items-center gap-2 text-sm text-dusk">
                    <svg width="14" height="14" viewBox="0 0 24 24" aria-hidden="true"><path d="M7 10V7a5 5 0 0 1 10 0v3M5 10h14v10H5z" fill="none" stroke="currentColor" strokeWidth="2" /></svg>
                    Locked until Premium is active
                  </span>
                ) : url ? (
                  <a href={url} className="btn btn-gold btn-sm" target="_blank" rel="noopener noreferrer">Download course file</a>
                ) : (
                  <span className="text-sm text-mist">The course file is being prepared and will appear here soon.</span>
                )}
                {unlocked && s.key === "skill_05" && <Link href="/roadmap" className="btn btn-line btn-sm ml-2">Open the roadmap</Link>}
              </div>
            </li>
          );
        })}
      </ul>
      {!unlocked && (
        <div className="mt-10 text-center">
          <Link href={me ? "/checkout" : "/register?plan=premium"} className="btn btn-gold">{me ? "Pay ₹59 with UPI" : "Choose Premium"}</Link>
        </div>
      )}
    </div>
  );
}
