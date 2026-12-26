import Link from "next/link";
import { redirect } from "next/navigation";
import type { Metadata } from "next";
import { Notice, StatusChip } from "@/components/ui";
import { fmtDate, fmtDateTime } from "@/lib/format";
import { getMe } from "@/lib/session";

export const metadata: Metadata = { title: "Payment status" };

export default async function PaymentStatusPage(props: PageProps<"/payment-status">) {
  const sp = await props.searchParams;
  const me = await getMe();
  if (!me) redirect("/login?next=/payment-status");
  const latest = me.payments[0];
  const state = !latest ? "none" : latest.status === "pending" ? (latest.upi_ref ? "review" : "pending") : latest.status;

  const copy: Record<string, { title: string; body: string }> = {
    none: { title: "No payment yet", body: "Start a checkout to pay for Premium." },
    pending: { title: "Waiting for your payment", body: "Pay with UPI and then enter the 12-digit UPI reference on the checkout page." },
    review: { title: "Payment received for checking", body: "We’re matching your UPI reference with the bank record. Premium unlocks as soon as it’s verified." },
    successful: { title: "Payment verified", body: `Premium is active until ${fmtDate(me.subscription.end_at)}.` },
    failed: { title: "Payment could not be verified", body: latest?.note || "We couldn’t match this payment. Check the UPI reference and try again, or contact support." },
    expired: { title: "Checkout expired", body: "No payment reference arrived within 48 hours. Start again when you’re ready." },
  };
  const c = copy[state];

  return (
    <div className="wrap max-w-3xl py-12 md:py-16">
      {sp.submitted && <div className="mb-6"><Notice tone="ok">UPI reference saved. Premium is not active yet — it unlocks after verification.</Notice></div>}
      <h1 className="text-[2.4rem] md:text-5xl">Payment status</h1>
      <section className="glass mt-8 p-6 sm:p-8" aria-live="polite">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-2xl">{c.title}</h2>
          {latest && <StatusChip status={state} />}
        </div>
        <p className="mt-3 text-mist">{c.body}</p>
        {latest && (
          <dl className="mt-6 grid gap-4 text-sm sm:grid-cols-3">
            <div><dt className="text-dusk">Amount</dt><dd className="mt-1 text-ivory">₹{latest.amount_inr}</dd></div>
            <div><dt className="text-dusk">UPI reference</dt><dd className="kbd-code mt-1 text-ivory">{latest.upi_ref || "—"}</dd></div>
            <div><dt className="text-dusk">Submitted</dt><dd className="mt-1 text-ivory">{fmtDateTime(latest.submitted_at)}</dd></div>
          </dl>
        )}
        <div className="mt-8 flex flex-wrap gap-3">
          {state === "successful" && <Link href="/premium" className="btn btn-gold">Open Premium skills</Link>}
          {(state === "pending" || state === "failed" || state === "expired" || state === "none") && <Link href="/checkout" className="btn btn-gold">{state === "pending" ? "Go to checkout" : "Pay again"}</Link>}
          <Link href="/payment-status" className="btn btn-line">Refresh status</Link>
          <Link href="/dashboard" className="btn btn-line">My dashboard</Link>
        </div>
      </section>
    </div>
  );
}
