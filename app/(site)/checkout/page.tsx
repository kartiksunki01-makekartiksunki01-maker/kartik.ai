import Link from "next/link";
import { redirect } from "next/navigation";
import type { Metadata } from "next";
import QRCode from "qrcode";
import { CopyButton } from "@/components/CopyButton";
import { Notice, StatusChip } from "@/components/ui";
import { UtrForm } from "./UtrForm";
import { getConfig } from "@/lib/config";
import { fmtDate, upiLink } from "@/lib/format";
import { getMe } from "@/lib/session";

export const metadata: Metadata = { title: "UPI checkout" };

export default async function CheckoutPage(props: PageProps<"/checkout">) {
  const sp = await props.searchParams;
  const me = await getMe();
  if (!me) redirect("/login?next=/checkout");
  const cfg = await getConfig();
  const amount = me.subscription.amount_inr || cfg.plan.price_inr;
  const note = `Shri.ai ${me.member.user_code}`;
  const link = upiLink(cfg.plan.upi_id, cfg.plan.payee_name, amount, note);
  const qr = await QRCode.toString(link, { type: "svg", margin: 1, color: { dark: "#0a1124", light: "#f6e9c2" } });
  const open = me.payments.find((p) => p.status === "pending");
  const welcome = typeof sp.welcome === "string" ? sp.welcome : "";
  const suspended = me.subscription.status === "suspended";

  return (
    <div className="wrap py-12 md:py-16">
      {welcome && (
        <div className="mb-8"><Notice tone="ok">Account created. Your unique User ID is <strong className="kbd-code">{me.member.user_code}</strong> — you can log in with it any time.</Notice></div>
      )}
      <h1 className="text-[2.4rem] md:text-5xl">Pay ₹{amount} with UPI</h1>
      <p className="mt-3 max-w-2xl text-lg text-mist">
        Premium switches on after we verify your payment. Clicking pay or coming back to this page does not activate it on its own.
      </p>

      {me.premium && (
        <div className="mt-6"><Notice tone="info">Premium is active until {fmtDate(me.subscription.end_at)}. Paying now adds 30 more days.</Notice></div>
      )}
      {suspended && <div className="mt-6"><Notice tone="bad">This account is suspended. Contact support before paying.</Notice></div>}

      <div className="mt-10 grid gap-6 lg:grid-cols-[1.1fr_1fr]">
        <section className="glass p-6 sm:p-8" aria-labelledby="pay-h">
          <h2 id="pay-h" className="font-sans text-sm font-semibold text-mist">1. Pay</h2>
          <dl className="mt-4 divide-y divide-line/80">
            <div className="flex items-center justify-between py-3"><dt className="text-mist">Amount</dt><dd className="font-display text-3xl text-gold-200">₹{amount}.00</dd></div>
            <div className="flex flex-wrap items-center justify-between gap-2 py-3"><dt className="text-mist">UPI ID</dt>
              <dd className="flex items-center gap-2"><span className="kbd-code text-ivory">{cfg.plan.upi_id}</span><CopyButton text={cfg.plan.upi_id} label="Copy UPI ID" /></dd></div>
            <div className="flex items-center justify-between py-3"><dt className="text-mist">Paying to</dt><dd className="text-ivory">{cfg.plan.payee_name}</dd></div>
            <div className="flex flex-wrap items-center justify-between gap-2 py-3"><dt className="text-mist">Payment note</dt><dd className="kbd-code text-sm text-ivory">{note}</dd></div>
          </dl>
          <a href={link} className="btn btn-gold mt-6 w-full">Pay ₹{amount} using a UPI app</a>
          <p className="mt-3 text-sm text-dusk">On Android this opens Google Pay, PhonePe, Paytm, BHIM or any UPI app with the amount filled in. On a computer, scan the QR code with your phone.</p>
          <div className="mt-6 flex flex-col items-center gap-3 sm:flex-row sm:items-start">
            <div className="w-44 shrink-0 overflow-hidden rounded-xl border border-gold-500/30 bg-gold-200 p-1.5" role="img" aria-label="UPI QR code for this payment" dangerouslySetInnerHTML={{ __html: qr }} />
            <p className="text-sm text-mist">Scan with any UPI app. The amount and note are filled in automatically, so please don’t change them.</p>
          </div>
        </section>

        <section className="glass p-6 sm:p-8" aria-labelledby="utr-h">
          <h2 id="utr-h" className="font-sans text-sm font-semibold text-mist">2. Enter your UPI reference</h2>
          <p className="mt-3 text-mist">After paying, open the payment in your UPI app and find the 12-digit <strong className="text-ivory">UPI Ref No.</strong> (also called UTR or transaction ID).</p>
          <div className="mt-5"><UtrForm current={open?.upi_ref || ""} disabled={suspended} /></div>
          <div className="mt-6 border-t border-line/80 pt-5">
            <div className="flex items-center justify-between">
              <span className="text-sm text-mist">Current payment</span>
              {open ? <StatusChip status={open.upi_ref ? "review" : "pending"} /> : <StatusChip status={me.payments[0]?.status || "pending"} />}
            </div>
            <p className="mt-2 text-sm text-dusk">An unpaid checkout expires after 48 hours. You can always start a new one here.</p>
            <Link href="/payment-status" className="btn btn-line btn-sm mt-4">See payment status</Link>
          </div>
        </section>
      </div>
    </div>
  );
}
