import type { Metadata } from "next";
import Link from "next/link";
import { Wordmark } from "@/components/Logo";

export const metadata: Metadata = { title: "Admin", robots: { index: false, follow: false } };

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <header className="border-b border-line/70 bg-night/80">
        <div className="wrap flex h-16 items-center justify-between">
          <Link href="/" aria-label="Back to the website"><Wordmark /></Link>
          <span className="chip chip-gold">Admin</span>
        </div>
      </header>
      <main className="flex-1">{children}</main>
    </>
  );
}
