import Link from "next/link";
import type { Metadata } from "next";
import { PageIntro } from "@/components/ui";
import { getConfig, type ToolMode } from "@/lib/config";

export const metadata: Metadata = { title: "Free AI tools" };

const TOOLS = [
  { key: "code_video", href: "/tools/video-generation", title: "Video generation for coding and workflows", body: "Turn code into a typed-out video, or a list of steps into an animated workflow. Exports MP4 or WebM.", note: "No separate AI-video subscription required." },
  { key: "agent_builder", href: "/tools/agent-builder", title: "AI agent creation", body: "Plan an AI agent’s job, tools, workflow and rules. Get a ready system prompt and a JSON blueprint." },
  { key: "video_editor", href: "/tools/video-editor", title: "AI video editing", body: "Trim, change speed, reframe to 9:16, auto-enhance colour, add text and export. Your video never leaves your device." },
] as const;

function Badge({ mode }: { mode: ToolMode }) {
  if (mode === "paid") return <span className="chip chip-gold">Premium</span>;
  if (mode === "off") return <span className="chip chip-mute">Paused</span>;
  return <span className="chip chip-free">Free</span>;
}

export default async function ToolsPage() {
  const cfg = await getConfig();
  return (
    <div className="wrap">
      <PageIntro title="Free AI tools">
        Open any tool and start. No account, no subscription and no payment needed.
      </PageIntro>
      <div className="grid gap-5 md:grid-cols-3">
        {TOOLS.map((t) => (
          <Link key={t.key} href={t.href} className="glass flex flex-col p-6 transition-colors hover:border-gold-500/50">
            <Badge mode={cfg.tools[t.key]} />
            <h2 className="mt-4 text-[1.6rem]">{t.title}</h2>
            <p className="mt-2 flex-1 text-mist">{t.body}</p>
            {"note" in t && <p className="mt-4 text-sm font-semibold text-gold-300">{t.note}</p>}
            <span className="btn btn-line btn-sm mt-6 self-start">Open tool</span>
          </Link>
        ))}
      </div>
      <section className="glass-quiet mt-8 flex flex-wrap items-center justify-between gap-4 p-6" aria-labelledby="free-course">
        <div>
          <h2 id="free-course" className="text-2xl">Free course</h2>
          <p className="mt-1 text-mist">A free starter course you can download and keep on your device.</p>
        </div>
        {cfg.free_course_url ? (
          <a href={cfg.free_course_url} className="btn btn-gold btn-sm" target="_blank" rel="noopener noreferrer">Download free course</a>
        ) : (
          <span className="text-sm text-mist">The course file is being prepared and will appear here soon.</span>
        )}
      </section>
      <p className="mt-8 text-sm text-dusk">Free tools run in your browser. They work best in Chrome on Android, Windows or Mac.</p>
    </div>
  );
}
