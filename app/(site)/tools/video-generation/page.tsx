import type { Metadata } from "next";
import { PageIntro } from "@/components/ui";
import { ToolGate } from "@/components/ToolGate";
import { CodeVideoStudio } from "@/components/tools/CodeVideoStudio";
import { getConfig } from "@/lib/config";

export const metadata: Metadata = { title: "Video generation for coding and workflows" };

export default async function Page() {
  const cfg = await getConfig();
  return (
    <div className="wrap">
      <PageIntro title="Video generation for coding and workflows" aside={<span className="chip chip-free">Free</span>}>
        Paste code to get a typed-out code video, or list steps to get an animated workflow.{" "}
        <strong className="font-semibold text-gold-200">No separate AI-video subscription required.</strong>
      </PageIntro>
      <ToolGate mode={cfg.tools.code_video}>
        <CodeVideoStudio />
      </ToolGate>
    </div>
  );
}
