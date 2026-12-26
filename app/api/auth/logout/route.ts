import { rpc } from "@/lib/db";
import { fail, sameOrigin } from "@/lib/request";
import { clearCookie, MEMBER_COOKIE, readCookie } from "@/lib/session";

export async function POST(req: Request) {
  if (!sameOrigin(req)) return fail("BAD_ORIGIN", 403);
  const token = await readCookie(MEMBER_COOKIE);
  if (token) await rpc("shri_logout", { p_token: token });
  await clearCookie(MEMBER_COOKIE);
  return Response.json({ ok: true });
}
