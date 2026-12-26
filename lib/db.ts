import "server-only";
import { unstable_rethrow } from "next/navigation";

export type RpcResult<T = Record<string, unknown>> =
  | ({ ok: true } & T)
  | { ok: false; error: string };

/**
 * Calls one of the shri_* database functions on Supabase.
 * Runs only on the server; the key never reaches the browser.
 */
export async function rpc<T = Record<string, unknown>>(
  fn: string,
  args: Record<string, unknown> = {},
): Promise<RpcResult<T>> {
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) return { ok: false, error: "SERVER_NOT_CONFIGURED" };
  try {
    const res = await fetch(`${url.replace(/\/$/, "")}/rest/v1/rpc/${fn}`, {
      method: "POST",
      headers: { apikey: key, "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify(args),
      cache: "no-store",
    });
    if (!res.ok) {
      console.error(`rpc ${fn} failed`, res.status, await res.text().catch(() => ""));
      return { ok: false, error: "SERVER_ERROR" };
    }
    const data = (await res.json()) as RpcResult<T> | null;
    return data ?? { ok: false, error: "UNAUTHORIZED" };
  } catch (e) {
    unstable_rethrow(e);
    console.error(`rpc ${fn} network error`, e);
    return { ok: false, error: "NETWORK" };
  }
}
