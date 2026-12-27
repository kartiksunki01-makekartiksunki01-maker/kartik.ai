"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";

type Item = { href: string; label: string };

export function MobileMenu({ items, signedIn }: { items: Item[]; signedIn: boolean }) {
  const pathname = usePathname();
  const [openOn, setOpenOn] = useState<string | null>(null);
  const open = openOn === pathname;
  const setOpen = (fn: (v: boolean) => boolean) => setOpenOn(fn(open) ? pathname : null);
  useEffect(() => {
    document.body.style.overflow = open ? "hidden" : "";
    return () => { document.body.style.overflow = ""; };
  }, [open]);

  return (
    <div className="site-menu lg:hidden">
      <button
        type="button"
        className="btn btn-line btn-sm px-3"
        aria-expanded={open}
        aria-controls="mobile-nav"
        onClick={() => setOpen((v) => !v)}
      >
        <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
          {open ? (
            <path d="M6 6l12 12M18 6L6 18" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
          ) : (
            <path d="M4 7h16M4 12h16M4 17h10" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
          )}
        </svg>
        <span>{open ? "Close" : "Menu"}</span>
      </button>
      {open && (
        <div id="mobile-nav" className="fixed inset-x-0 top-[4.25rem] bottom-0 z-40 bg-night/95 backdrop-blur-md toast-in">
          <nav className="wrap flex flex-col gap-1 py-6" aria-label="Mobile">
            {items.map((it) => (
              <Link
                key={it.href}
                href={it.href}
                className={`rounded-xl px-4 py-3.5 text-lg ${pathname === it.href ? "bg-navy-800 text-gold-200" : "text-ivory"}`}
              >
                {it.label}
              </Link>
            ))}
            <div className="mt-4 grid grid-cols-2 gap-3">
              {signedIn ? (
                <Link href="/dashboard" className="btn btn-line">Dashboard</Link>
              ) : (
                <Link href="/login" className="btn btn-line">Log in</Link>
              )}
              <Link href="/pricing" className="btn btn-gold">Get Premium</Link>
            </div>
          </nav>
        </div>
      )}
    </div>
  );
}
