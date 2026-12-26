"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { postJSON } from "@/lib/client";

export function LogoutButton({ className = "btn btn-line btn-sm" }: { className?: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  return (
    <button type="button" className={className} disabled={busy} onClick={async () => {
      setBusy(true);
      await postJSON("/api/auth/logout", {});
      router.replace("/");
      router.refresh();
    }}>
      {busy ? "Logging out…" : "Log out"}
    </button>
  );
}
