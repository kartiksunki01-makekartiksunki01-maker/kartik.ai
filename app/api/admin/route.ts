import { after } from "next/server";
import { rpc } from "@/lib/db";
import { sendPasswordChanged } from "@/lib/mail";
import { clientIp, fail, readJson, sameOrigin, str } from "@/lib/request";
import { ADMIN_COOKIE, clearCookie, readCookie, setAdminCookie } from "@/lib/session";

const UUID = /^[0-9a-f-]{36}$/i;

// Every admin action is authorised again inside the database with the admin session token.
export async function POST(req: Request) {
  if (!sameOrigin(req)) return fail("BAD_ORIGIN", 403);
  const b = await readJson(req);
  if (!b) return fail("BAD_REQUEST");
  const action = str(b.action, 40);
  const ip = clientIp(req);

  if (action === "setup" || action === "login") {
    const r = action === "setup"
      ? await rpc<{ token: string }>("shri_admin_setup", { p_code: str(b.code, 100), p_username: str(b.username, 40), p_password: str(b.password, 200), p_ip: ip })
      : await rpc<{ token: string }>("shri_admin_login", { p_username: str(b.username, 40), p_password: str(b.password, 200), p_ip: ip });
    if (!r.ok) return fail(r.error, r.error === "RATE_LIMIT" ? 429 : 401);
    await setAdminCookie(r.token);
    return Response.json({ ok: true });
  }

  const token = await readCookie(ADMIN_COOKIE);
  if (!token) return fail("UNAUTHORIZED", 401);

  let r;
  switch (action) {
    case "logout":
      await rpc("shri_logout", { p_token: token });
      await clearCookie(ADMIN_COOKIE);
      return Response.json({ ok: true });
    case "overview":
      r = await rpc("shri_admin_overview", { p_token: token });
      break;
    case "members":
      r = await rpc("shri_admin_members", { p_token: token, p_search: str(b.q, 80) || null });
      break;
    case "payments":
      r = await rpc("shri_admin_payments", { p_token: token, p_status: str(b.status, 20) || null });
      break;
    case "review": {
      const id = str(b.payment_id, 40);
      if (!UUID.test(id)) return fail("BAD_REQUEST");
      r = await rpc("shri_admin_review_payment", { p_token: token, p_payment_id: id, p_approve: b.approve === true, p_note: str(b.note, 300) || null });
      break;
    }
    case "subscription": {
      const id = str(b.member_id, 40);
      if (!UUID.test(id)) return fail("BAD_REQUEST");
      const days = typeof b.days === "number" ? Math.round(b.days) : 30;
      r = await rpc("shri_admin_set_subscription", { p_token: token, p_member_id: id, p_action: str(b.op, 20), p_days: days });
      break;
    }
    case "reset_password": {
      const id = str(b.member_id, 40);
      if (!UUID.test(id)) return fail("BAD_REQUEST");
      r = await rpc<{ email?: string }>("shri_admin_reset_password", { p_token: token, p_member_id: id });
      if (r.ok) {
        const email = r.email as string | undefined;
        if (email) after(() => sendPasswordChanged(email));
      }
      break;
    }
    case "settings":
      r = await rpc("shri_admin_settings", { p_token: token });
      break;
    case "update_setting":
      if (!b.value || typeof b.value !== "object") return fail("BAD_REQUEST");
      r = await rpc("shri_admin_update_setting", { p_token: token, p_key: str(b.key, 20), p_value: b.value });
      break;
    case "messages":
      r = await rpc("shri_admin_messages", { p_token: token, p_mark_read: b.mark_read === true });
      break;
    default:
      return fail("INVALID_ACTION");
  }
  if (!r.ok) {
    if (r.error === "UNAUTHORIZED") await clearCookie(ADMIN_COOKIE);
    return fail(r.error, r.error === "UNAUTHORIZED" ? 401 : 400);
  }
  return Response.json(r);
}
