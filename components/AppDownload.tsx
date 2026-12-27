"use client";
import { useSyncExternalStore } from "react";

export const APK_URL =
  "https://github.com/kartiksunki01-makekartiksunki01-maker/kartik.ai/raw/main/downloads/RaceOrRise.apk";

const noChange = () => () => {};

/** Download link for the Android app. Hidden when the page is already open inside the app. */
export function AppDownload({ className, label = "Download Android app" }: { className?: string; label?: string }) {
  const inApp = useSyncExternalStore(noChange, () => navigator.userAgent.includes("RaceOrRiseApp"), () => false);
  if (inApp) return null;
  return (
    <a href={APK_URL} className={className} rel="noopener">
      {label}
    </a>
  );
}
