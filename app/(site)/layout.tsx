import { headers } from "next/headers";
import { AppTabs } from "@/components/AppTabs";
import { SiteHeader } from "@/components/SiteHeader";
import { SiteFooter } from "@/components/SiteFooter";

export default async function SiteLayout({ children }: { children: React.ReactNode }) {
  // The Android app adds this to its user agent (see android/MainActivity.java).
  const inApp = (await headers()).get("user-agent")?.includes("RaceOrRiseApp") ?? false;
  return (
    <div className={`flex flex-1 flex-col ${inApp ? "in-app" : ""}`}>
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[60] focus:rounded-lg focus:bg-gold-500 focus:px-4 focus:py-2 focus:text-night">Skip to content</a>
      <SiteHeader />
      <main id="main" className="flex-1">{children}</main>
      <SiteFooter />
      {inApp && <AppTabs />}
    </div>
  );
}
