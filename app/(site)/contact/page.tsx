import type { Metadata } from "next";
import { PageIntro } from "@/components/ui";
import { ContactForm } from "./ContactForm";
import { getConfig } from "@/lib/config";

export const metadata: Metadata = { title: "Contact & support" };

export default async function ContactPage() {
  const cfg = await getConfig();
  const wa = cfg.contact.whatsapp.replace(/\D/g, "");
  return (
    <div className="wrap">
      <PageIntro title="Contact & support">Questions about payments, your account or the tools? Send a message and we’ll reply.</PageIntro>
      <div className="grid gap-6 lg:grid-cols-[1fr_360px]">
        <div className="glass p-6 sm:p-8"><ContactForm /></div>
        <aside className="space-y-4">
          <div className="glass-quiet p-5">
            <h2 className="font-sans text-sm font-semibold text-ivory">Payment not verified yet?</h2>
            <p className="mt-2 text-sm text-mist">Include your User ID and the 12-digit UPI reference so we can find it quickly.</p>
          </div>
          {(cfg.contact.email || wa) && (
            <div className="glass-quiet p-5">
              <h2 className="font-sans text-sm font-semibold text-ivory">Other ways to reach us</h2>
              <ul className="mt-2 space-y-2 text-sm">
                {cfg.contact.email && <li><a className="text-gold-300 hover:text-gold-200" href={`mailto:${cfg.contact.email}`}>{cfg.contact.email}</a></li>}
                {wa && <li><a className="text-gold-300 hover:text-gold-200" href={`https://wa.me/${wa.length === 10 ? "91" + wa : wa}`} target="_blank" rel="noopener noreferrer">WhatsApp</a></li>}
              </ul>
            </div>
          )}
        </aside>
      </div>
    </div>
  );
}
