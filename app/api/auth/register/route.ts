import { rpc } from "@/lib/db";
import { clientIp, fail, readJson, sameOrigin, str } from "@/lib/request";
import { setMemberCookie } from "@/lib/session";

export async function POST(req: Request) {
  if (!sameOrigin(req)) return fail("BAD_ORIGIN", 403);
  const b = await readJson(req);
  if (!b || b.plan !== "premium_monthly") return fail("BAD_REQUEST");
  const r = await rpc<{ token: string; user_code: string }>("shri_register", {
    p_name: str(b.name, 80), p_mobile: str(b.mobile, 20), p_email: str(b.email, 120), p_password: str(b.password, 200), p_ip: clientIp(req),
  });
  if (!r.ok) return fail(r.error);
  await setMemberCookie(r.token);
  return Response.json({ ok: true, user_code: r.user_code });
}
