import type { Metadata } from "next";

export const metadata: Metadata = { title: "Privacy policy" };

export default function PrivacyPage() {
  return (
    <div className="wrap max-w-3xl py-14 md:py-20 prose-legal">
      <h1 className="text-4xl md:text-5xl">Privacy policy</h1>
      <p className="mt-3 text-sm">Last updated: 28 December 2026</p>
      <h2>What we collect</h2>
      <ul>
        <li><strong>Free tools:</strong> nothing. The agent builder, video editor and code video generator run in your browser. Your videos, code and drafts stay on your device.</li>
        <li><strong>Premium members:</strong> your full name, mobile number, email address (if you give one), a securely hashed password, your User ID, and your subscription and payment records, including the UPI reference numbers you submit.</li>
        <li><strong>Support messages:</strong> the name, contact detail and message you send through the Contact page.</li>
      </ul>
      <h2>What we don’t collect</h2>
      <p>We never ask for or store card numbers, bank account numbers, UPI PINs or OTPs. Payments happen inside your own UPI app.</p>
      <h2>Passwords</h2>
      <p>Passwords are stored only as bcrypt hashes. Nobody, including the admin, can read your password. If you forget it, we email a reset code (sent through Gmail) to the address on your account, or an admin sets a temporary password for you.</p>
      <h2>Cookies</h2>
      <p>We use one essential cookie to keep you logged in. We don’t use advertising or tracking cookies.</p>
      <h2>Where data is stored</h2>
      <p>Account data is stored in a Supabase Postgres database. The website is hosted on Vercel. Data is used only to run your account and verify payments.</p>
      <h2>Your choices</h2>
      <p>You can update your name, email and password from your dashboard. To delete your account and data, contact support from the Contact page with your User ID.</p>
      <h2>Contact</h2>
      <p>Questions about privacy? Use the Contact page and we’ll reply.</p>
    </div>
  );
}
