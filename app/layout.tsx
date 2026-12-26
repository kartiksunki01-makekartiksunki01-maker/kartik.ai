import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = {
  metadataBase: new URL("https://shriai-kartik.vercel.app"),
  title: { default: "Shri.ai — Free AI tools and Premium AI skills", template: "%s · Shri.ai" },
  description: "Build AI agents, edit videos and turn code into videos for free with no account. Unlock Premium AI skills for ₹59 a month.",
  openGraph: { title: "Shri.ai", description: "Free AI tools and Premium AI skills for ₹59 a month.", type: "website" },
};

export const viewport: Viewport = { themeColor: "#070c1a", width: "device-width", initialScale: 1 };

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className="h-full antialiased">
      <body className="flex min-h-full flex-col">{children}</body>
    </html>
  );
}
