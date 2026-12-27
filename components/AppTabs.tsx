"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect } from "react";

// Bottom tab bar, rendered only inside the Android app.
const TABS = [
  { href: "/", label: "Home", icon: "M4 11.5 12 4l8 7.5M6.5 10v9.5h4v-5h3v5h4V10" },
  { href: "/tools", label: "Tools", icon: "M14.5 6.5a4 4 0 0 0-5.2 5.2L4 17v3h3l5.3-5.3a4 4 0 0 0 5.2-5.2l-2.7 2.7-2.9-.8-.8-2.9z" },
  { href: "/premium", label: "Premium", icon: "M4 8l4 4 4-7 4 7 4-4-2 11H6z" },
  { href: "/roadmap", label: "Roadmap", icon: "M6 20v-3c0-3 12-3 12-7V8M6 14a2 2 0 1 0 0-.1M18 8a2 2 0 1 0 0-.1" },
  { href: "/pricing", label: "Pricing", icon: "M7 5h10M7 9h10M7 5c8 0 8 9 0 9l7 6" },
  { href: "/contact", label: "Support", icon: "M5 5h14v11H10l-5 4z M9 10h.1M12 10h.1M15 10h.1" },
];

export function AppTabs() {
  const pathname = usePathname();
  const active = TABS.findIndex((t) => (t.href === "/" ? pathname === "/" : pathname.startsWith(t.href)));

  // A ripple that starts where the finger touched, on every button and tab.
  useEffect(() => {
    const press = (e: PointerEvent) => {
      const el = (e.target as Element).closest<HTMLElement>(".btn, .app-tab");
      if (!el) return;
      const box = el.getBoundingClientRect();
      el.style.setProperty("--tap-x", `${e.clientX - box.left}px`);
      el.style.setProperty("--tap-y", `${e.clientY - box.top}px`);
      el.classList.remove("tapped");
      void el.offsetWidth; // restart the animation
      el.classList.add("tapped");
    };
    document.addEventListener("pointerdown", press);
    return () => document.removeEventListener("pointerdown", press);
  }, []);

  return (
    <nav className="app-tabs" aria-label="App">
      <div className="app-tabs-row">
        {active >= 0 && <span className="app-pill" style={{ transform: `translateX(${active * 100}%)` }} aria-hidden="true" />}
        {TABS.map((t, i) => (
          <Link key={t.href} href={t.href} className="app-tab" aria-current={i === active ? "page" : undefined}>
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d={t.icon} pathLength={1} />
            </svg>
            <span>{t.label}</span>
          </Link>
        ))}
      </div>
    </nav>
  );
}
