import Link from "next/link";
import type { ReactNode } from "react";
import type { ToolMode } from "@/lib/config";
import { getMe } from "@/lib/session";

export async function ToolGate({ mode, children }: { mode: ToolMode; children: ReactNode }) {
  if (mode === "off") {
    return (
      <div className="glass p-8 text-center">
        <h2 className="text-2xl">This tool is switched off for now</h2>
        <p className="mt-2 text-mist">The admin has paused it temporarily. Try the other free tools meanwhile.</p>
        <Link href="/tools" className="btn btn-line mt-6">See all free tools</Link>
      </div>
    );
  }
  if (mode === "paid") {
    const me = await getMe();
    if (!me?.premium) {
      return (
        <div className="glass p-8 text-center">
          <h2 className="text-2xl">This tool is part of Premium right now</h2>
          <p className="mt-2 text-mist">Premium costs ₹59 a month and unlocks after your UPI payment is verified.</p>
          <div className="mt-6 flex justify-center gap-3">
            <Link href="/pricing" className="btn btn-gold">See Premium</Link>
            {!me && <Link href="/login" className="btn btn-line">Log in</Link>}
          </div>
        </div>
      );
    }
  }
  return <>{children}</>;
}
