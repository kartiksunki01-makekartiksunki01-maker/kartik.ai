import { rpc } from "@/lib/db";
import { fail, readJson, sameOrigin, str } from "@/lib/request";
import { MEMBER_COOKIE, readCookie } from "@/lib/session";

// Records the UPI reference (UTR) the member typed. This does NOT activate Premium:
// only an admin can mark the payment successful after checking the bank record.
export async function POST(req: Request) {
  if (!sameOrigin(req)) return fail("BAD_ORIGIN", 403);
  const token = await readCookie(MEMBER_COOKIE);
  if (!token) return fail("UNAUTHORIZED", 401);
  const b = await readJson(req);
  if (!b) return fail("BAD_REQUEST");
  const r = await rpc("shri_submit_payment", { p_token: token, p_upi_ref: str(b.upi_ref, 40) });
  if (!r.ok) return fail(r.error);
  return Response.json({ ok: true });
}
