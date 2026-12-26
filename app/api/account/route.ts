import { rpc } from "@/lib/db";
import { fail, readJson, sameOrigin, str } from "@/lib/request";
import { MEMBER_COOKIE, readCookie } from "@/lib/session";

export async function POST(req: Request) {
  if (!sameOrigin(req)) return fail("BAD_ORIGIN", 403);
  const token = await readCookie(MEMBER_COOKIE);
  if (!token) return fail("UNAUTHORIZED", 401);
  const b = await readJson(req);
  if (!b) return fail("BAD_REQUEST");
  const r = await rpc("shri_update_account", {
    p_token: token, p_name: str(b.name, 80), p_email: str(b.email, 120),
    p_current_password: str(b.current_password, 200), p_new_password: str(b.new_password, 200) || null,
  });
  if (!r.ok) return fail(r.error);
  return Response.json({ ok: true });
}
