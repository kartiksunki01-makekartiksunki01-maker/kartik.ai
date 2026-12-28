import { after } from "next/server";
import { rpc } from "@/lib/db";
import { sendPasswordChanged } from "@/lib/mail";
import { fail, readJson, sameOrigin, str } from "@/lib/request";
import { MEMBER_COOKIE, readCookie } from "@/lib/session";

export async function POST(req: Request) {
  if (!sameOrigin(req)) return fail("BAD_ORIGIN", 403);
  const token = await readCookie(MEMBER_COOKIE);
  if (!token) return fail("UNAUTHORIZED", 401);
  const b = await readJson(req);
  if (!b) return fail("BAD_REQUEST");
  const newPassword = str(b.new_password, 200);
  const before = newPassword ? await rpc<{ member: { email: string | null } }>("shri_me", { p_token: token }) : null;
  const r = await rpc("shri_update_account", {
    p_token: token, p_name: str(b.name, 80), p_email: str(b.email, 120),
    p_current_password: str(b.current_password, 200), p_new_password: newPassword || null,
  });
  if (!r.ok) return fail(r.error);
  if (newPassword) {
    const to = (before?.ok && before.member.email) || str(b.email, 120).trim();
    if (to) after(() => sendPasswordChanged(to));
  }
  return Response.json({ ok: true });
}
