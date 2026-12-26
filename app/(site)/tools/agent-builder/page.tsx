import type { Metadata } from "next";
import { PageIntro } from "@/components/ui";
import { ToolGate } from "@/components/ToolGate";
import { AgentBuilder } from "@/components/tools/AgentBuilder";
import { getConfig } from "@/lib/config";

export const metadata: Metadata = { title: "AI agent creation" };

export default async function Page() {
  const cfg = await getConfig();
  return (
    <div className="wrap">
      <PageIntro title="AI agent creation" aside={<span className="chip chip-free">Free</span>}>
        Describe the agent, pick its tools and steps, and copy a ready system prompt into the AI you use.
      </PageIntro>
      <ToolGate mode={cfg.tools.agent_builder}>
        <AgentBuilder />
      </ToolGate>
    </div>
  );
}
