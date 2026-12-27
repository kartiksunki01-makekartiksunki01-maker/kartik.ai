import Link from "next/link";
import { AppDownload } from "./AppDownload";
import { Wordmark } from "./Logo";

export function SiteFooter() {
  return (
    <footer className="mt-24 border-t border-line/70">
      <div className="wrap grid gap-10 py-12 md:grid-cols-[1.4fr_1fr_1fr_1fr]">
        <div className="max-w-sm">
          <Wordmark />
          <p className="mt-4 text-sm text-mist">
            Free AI tools you can open and use right away, and premium skills for ₹59 a month.
          </p>
          <AppDownload className="btn btn-line btn-sm mt-5" />
        </div>
        <FooterCol title="Free tools" links={[["/tools/agent-builder", "AI agent builder"], ["/tools/video-editor", "Video editor"], ["/tools/video-generation", "Code & workflow videos"]]} />
        <FooterCol title="Premium" links={[["/pricing", "Pricing"], ["/premium", "Premium skills"], ["/roadmap", "SI roadmap"], ["/dashboard", "My account"]]} />
        <FooterCol title="Help" links={[["/contact", "Contact & support"], ["/privacy", "Privacy policy"], ["/terms", "Terms & conditions"]]} />
      </div>
      <div className="wrap flex flex-col gap-2 border-t border-line/50 py-6 text-xs text-dusk sm:flex-row sm:justify-between">
        <span>© {new Date().getFullYear()} Shri.ai</span>
        <span>Payments are verified manually before premium access is switched on.</span>
      </div>
    </footer>
  );
}

function FooterCol({ title, links }: { title: string; links: [string, string][] }) {
  return (
    <div>
      <h2 className="font-sans text-sm font-semibold text-ivory">{title}</h2>
      <ul className="mt-3 space-y-2 text-sm">
        {links.map(([href, label]) => (
          <li key={href}>
            <Link href={href} className="text-mist hover:text-gold-200">{label}</Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
