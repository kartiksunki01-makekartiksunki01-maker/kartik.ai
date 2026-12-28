import { after } from "next/server";
import { rpc } from "@/lib/db";
import { sendPasswordChanged } from "@/lib/mail";
import { clientIp, fail, readJson, sameOrigin, str } from "@/lib/request";

export async function POST(req: Request) {
  if (!sameOrigin(req)) return fail("BAD_ORIGIN", 403);
  const b = await readJson(req);
  if (!b) return fail("BAD_REQUEST");
  const r = await rpc<{ email?: string }>("shri_reset_confirm", {
    p_identifier: str(b.identifier, 120), p_code: str(b.code, 12), p_new_password: str(b.password, 200), p_ip: clientIp(req),
  });
  if (!r.ok) return fail(r.error, r.error === "RATE_LIMIT" ? 429 : 400);
  const { email } = r;
  if (email) after(() => sendPasswordChanged(email));
  return Response.json({ ok: true });
}
