import { after } from "next/server";
import { rpc } from "@/lib/db";
import { mailReady, sendResetCode } from "@/lib/mail";
import { clientIp, fail, readJson, sameOrigin, str } from "@/lib/request";

export async function POST(req: Request) {
  if (!sameOrigin(req)) return fail("BAD_ORIGIN", 403);
  const b = await readJson(req);
  const identifier = str(b?.identifier, 120).trim();
  if (!identifier) return fail("BAD_REQUEST");
  const secret = process.env.RESET_SERVER_SECRET;
  if (!mailReady() || !secret) return fail("MAIL_NOT_CONFIGURED", 503);
  const r = await rpc<{ send: boolean; email?: string; code?: string }>("shri_reset_start", {
    p_secret: secret, p_identifier: identifier, p_ip: clientIp(req),
  });
  if (!r.ok) return fail(r.error === "UNAUTHORIZED" ? "SERVER_ERROR" : r.error, r.error === "RATE_LIMIT" ? 429 : 400);
  // Send after replying, so the response time doesn't reveal whether the account exists.
  const { send, email, code } = r;
  if (send && email && code) after(() => sendResetCode(email, code));
  return Response.json({ ok: true });
}
