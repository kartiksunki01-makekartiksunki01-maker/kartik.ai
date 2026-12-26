import { rpc } from "@/lib/db";
import { clientIp, fail, readJson, sameOrigin, str } from "@/lib/request";
import { setMemberCookie } from "@/lib/session";

export async function POST(req: Request) {
  if (!sameOrigin(req)) return fail("BAD_ORIGIN", 403);
  const b = await readJson(req);
  if (!b) return fail("BAD_REQUEST");
  const r = await rpc<{ token: string }>("shri_login", { p_identifier: str(b.identifier, 120), p_password: str(b.password, 200), p_ip: clientIp(req) });
  if (!r.ok) return fail(r.error, r.error === "RATE_LIMIT" ? 429 : 401);
  await setMemberCookie(r.token);
  return Response.json({ ok: true });
}
