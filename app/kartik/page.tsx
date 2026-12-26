import { AdminApp } from "./AdminApp";
import { AdminAuth } from "./AdminAuth";
import { rpc } from "@/lib/db";
import { isAdmin } from "@/lib/session";

export default async function AdminPage() {
  if (await isAdmin()) return <AdminApp />;
  const status = await rpc<{ has_admin: boolean }>("shri_admin_status");
  return <AdminAuth hasAdmin={status.ok ? status.has_admin : true} />;
}
