import type { Metadata } from "next";
import { PageIntro } from "@/components/ui";
import { ToolGate } from "@/components/ToolGate";
import { VideoEditor } from "@/components/tools/VideoEditor";
import { getConfig } from "@/lib/config";

export const metadata: Metadata = { title: "AI video editing" };

export default async function Page() {
  const cfg = await getConfig();
  return (
    <div className="wrap">
      <PageIntro title="AI video editing" aside={<span className="chip chip-free">Free</span>}>
        Trim, reframe, auto-enhance and caption a video in your browser. Your file is never uploaded.
      </PageIntro>
      <ToolGate mode={cfg.tools.video_editor}>
        <VideoEditor />
      </ToolGate>
    </div>
  );
}
