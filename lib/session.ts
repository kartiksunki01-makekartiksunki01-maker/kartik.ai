import "server-only";
import { cookies } from "next/headers";
import { cache } from "react";
import { rpc } from "./db";

export const MEMBER_COOKIE = "shri_session";
export const ADMIN_COOKIE = "shri_admin";

const base = {
  httpOnly: true,
  secure: process.env.NODE_ENV === "production",
  sameSite: "lax" as const,
  path: "/",
};

export async function setMemberCookie(token: string) {
  (await cookies()).set(MEMBER_COOKIE, token, { ...base, maxAge: 60 * 60 * 24 * 30 });
}
export async function setAdminCookie(token: string) {
  (await cookies()).set(ADMIN_COOKIE, token, { ...base, sameSite: "strict", maxAge: 60 * 60 * 12 });
}
export async function clearCookie(name: string) {
  (await cookies()).set(name, "", { ...base, maxAge: 0 });
}
export async function readCookie(name: string): Promise<string | null> {
  return (await cookies()).get(name)?.value || null;
}

export type Payment = {
  id: string;
  amount_inr: number;
  upi_ref: string | null;
  status: "pending" | "successful" | "failed" | "expired";
  note: string | null;
  created_at: string;
  submitted_at: string | null;
  verified_at: string | null;
};

export type Me = {
  premium: boolean;
  member: { user_code: string; full_name: string; mobile: string; email: string | null; status: string; created_at: string };
  subscription: { plan: string; amount_inr: number; status: string; start_at: string | null; end_at: string | null };
  payments: Payment[];
};

/** Current paid member (or null). Cached for one request. */
export const getMe = cache(async (): Promise<Me | null> => {
  const token = await readCookie(MEMBER_COOKIE);
  if (!token) return null;
  const r = await rpc<Me>("shri_me", { p_token: token });
  return r.ok ? r : null;
});

export const isAdmin = cache(async (): Promise<boolean> => {
  const token = await readCookie(ADMIN_COOKIE);
  if (!token) return false;
  const r = await rpc("shri_admin_overview", { p_token: token });
  return r.ok;
});
