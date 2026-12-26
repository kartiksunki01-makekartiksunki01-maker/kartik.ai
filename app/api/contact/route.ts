import { rpc } from "@/lib/db";
import { clientIp, fail, readJson, sameOrigin, str } from "@/lib/request";

export async function POST(req: Request) {
  if (!sameOrigin(req)) return fail("BAD_ORIGIN", 403);
  const b = await readJson(req);
  if (!b) return fail("BAD_REQUEST");
  const r = await rpc("shri_contact", { p_name: str(b.name, 80), p_contact: str(b.contact, 120), p_message: str(b.message, 2000), p_ip: clientIp(req) });
  if (!r.ok) return fail(r.error);
  return Response.json({ ok: true });
}
