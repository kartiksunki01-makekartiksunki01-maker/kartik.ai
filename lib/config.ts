import "server-only";
import { cache } from "react";
import { rpc } from "./db";

export type ToolMode = "free" | "paid" | "off";
export type PublicConfig = {
  email_mode: "optional" | "required";
  plan: { price_inr: number; upi_id: string; payee_name: string };
  tools: { agent_builder: ToolMode; video_editor: ToolMode; code_video: ToolMode };
  contact: { email: string; whatsapp: string };
  free_course_url: string;
};

const FALLBACK: PublicConfig = {
  email_mode: "optional",
  plan: { price_inr: 59, upi_id: "7507393931@ybl", payee_name: "Shri.ai" },
  tools: { agent_builder: "free", video_editor: "free", code_video: "free" },
  contact: { email: "", whatsapp: "" },
  free_course_url: "",
};

export const getConfig = cache(async (): Promise<PublicConfig> => {
  const r = await rpc<PublicConfig>("shri_public_config");
  if (!r.ok) return FALLBACK;
  return { ...FALLBACK, ...r, plan: { ...FALLBACK.plan, ...(r.plan || {}) }, tools: { ...FALLBACK.tools, ...(r.tools || {}) } };
});
