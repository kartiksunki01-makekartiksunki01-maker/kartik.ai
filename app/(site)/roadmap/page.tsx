import Link from "next/link";
import type { Metadata } from "next";
import { PageIntro, Notice } from "@/components/ui";
import { ROADMAP } from "@/lib/content";
import { getMe } from "@/lib/session";

export const metadata: Metadata = { title: "SI learning roadmap" };

export default async function RoadmapPage() {
  const me = await getMe();
  const full = Boolean(me?.premium);
  return (
    <div className="wrap max-w-4xl">
      <PageIntro title="The SI learning roadmap" aside={<span className={`chip ${full ? "chip-ok" : "chip-gold"}`}>{full ? "Full access" : "Premium Skill 05"}</span>}>
        Seven stages that take you from the basics of how language models work to reading and reproducing AI research.
        Each stage ends with a hands-on project.
      </PageIntro>
      {!full && (
        <div className="mb-10"><Notice tone="info">Everyone can see the stages. Exercises and projects open for Premium members. <Link href={me ? "/checkout" : "/register?plan=premium"} className="font-semibold underline">Unlock for ₹59/month</Link></Notice></div>
      )}
      <ol className="relative border-l border-gold-500/30 pl-8">
        {ROADMAP.map((st, i) => (
          <li key={st.title} className="relative pb-12 last:pb-0">
            <span className="absolute -left-[2.85rem] top-0 flex h-9 w-9 items-center justify-center rounded-full border border-gold-500/50 bg-navy-900 font-display text-gold-300">{i + 1}</span>
            <h2 className="text-[1.75rem]">{st.title}</h2>
            <p className="mt-2 text-mist">{st.outline}</p>
            {full ? (
              <div className="glass-quiet mt-5 p-5">
                <h3 className="font-sans text-sm font-semibold text-ivory">Exercises</h3>
                <ul className="mt-2 list-disc space-y-1.5 pl-5 text-mist">{st.exercises.map((e) => <li key={e}>{e}</li>)}</ul>
                <h3 className="mt-4 font-sans text-sm font-semibold text-ivory">Project</h3>
                <p className="mt-1 text-gold-200">{st.project}</p>
              </div>
            ) : (
              <p className="mt-3 text-sm text-dusk">{st.exercises.length} exercises and a project, open to Premium members</p>
            )}
          </li>
        ))}
      </ol>
    </div>
  );
}
