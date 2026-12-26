import type { Metadata } from "next";

export const metadata: Metadata = { title: "Terms & conditions" };

export default function TermsPage() {
  return (
    <div className="wrap max-w-3xl py-14 md:py-20 prose-legal">
      <h1 className="text-4xl md:text-5xl">Terms &amp; conditions</h1>
      <p className="mt-3 text-sm">Last updated: 26 December 2026</p>
      <h2>Free tools</h2>
      <p>Free tools can be used without an account. They are provided as they are. You are responsible for the content you create and for having the rights to any video or code you use.</p>
      <h2>Premium plan</h2>
      <ul>
        <li>Premium costs ₹59 per month, paid by UPI.</li>
        <li>Each verified payment gives 30 days of Premium access. There is no automatic renewal; you pay again to continue.</li>
        <li>Premium is switched on only after the payment is verified by the admin. Submitting a UPI reference does not activate it by itself.</li>
        <li>Submitting a false or someone else’s UPI reference can lead to the account being suspended.</li>
      </ul>
      <h2>Your account</h2>
      <p>Keep your password private. One account is for one person. Course files are for your personal learning and may not be resold or shared publicly.</p>
      <h2>Payment problems</h2>
      <p>If you paid twice, paid the wrong amount or your payment isn’t verified, contact support with your User ID and UPI reference and we will review it.</p>
      <h2>Changes</h2>
      <p>We may update these terms. The date above shows the latest version.</p>
    </div>
  );
}
