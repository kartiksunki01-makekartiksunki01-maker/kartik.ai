import Link from "next/link";
import { Wordmark } from "./Logo";
import { MobileMenu } from "./MobileMenu";
import { MEMBER_COOKIE, readCookie } from "@/lib/session";

const NAV = [
  { href: "/tools", label: "Free tools" },
  { href: "/premium", label: "Premium skills" },
  { href: "/roadmap", label: "SI roadmap" },
  { href: "/pricing", label: "Pricing" },
  { href: "/contact", label: "Support" },
];

export async function SiteHeader() {
  const signedIn = Boolean(await readCookie(MEMBER_COOKIE));
  return (
    <header className="sticky top-0 z-50 border-b border-line/70 bg-night/75 backdrop-blur-md">
      <div className="wrap flex h-[4.25rem] items-center justify-between gap-4">
        <Link href="/" aria-label="Shri.ai home" className="shrink-0">
          <Wordmark />
        </Link>
        <nav className="site-nav hidden items-center gap-1 lg:flex" aria-label="Main">
          {NAV.map((n) => (
            <Link key={n.href} href={n.href} className="rounded-full px-3.5 py-2 text-[0.94rem] text-mist transition-colors hover:text-ivory">
              {n.label}
            </Link>
          ))}
        </nav>
        <div className="site-actions hidden items-center gap-2 lg:flex">
          {signedIn ? (
            <Link href="/dashboard" className="btn btn-line btn-sm">Dashboard</Link>
          ) : (
            <Link href="/login" className="btn btn-line btn-sm">Log in</Link>
          )}
          <Link href="/pricing" className="btn btn-gold btn-sm">Get Premium</Link>
        </div>
        <MobileMenu items={NAV} signedIn={signedIn} />
      </div>
    </header>
  );
}
