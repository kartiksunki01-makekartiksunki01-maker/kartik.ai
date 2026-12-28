import Link from "next/link";
import type { Metadata } from "next";
import { ForgotForm } from "./ForgotForm";
import { mailReady } from "@/lib/mail";

export const metadata: Metadata = { title: "Forgot password" };
export const dynamic = "force-dynamic";

export default function ForgotPage() {
  const ready = mailReady() && Boolean(process.env.RESET_SERVER_SECRET);
  return (
    <div className="wrap flex justify-center py-14 md:py-24">
      <div className="w-full max-w-md">
        <h1 className="text-center text-4xl">Forgot password</h1>
        <p className="mt-3 text-center text-mist">We email a 6-digit code to the address on your account.</p>
        <div className="glass mt-8 p-6 sm:p-7">
          {ready ? <ForgotForm /> : <p className="text-mist">Reset by email isn’t switched on yet. Contact support and we’ll set a new password for you.</p>}
        </div>
        <p className="mt-6 text-center text-sm text-mist">
          No email on your account? <Link href="/contact" className="font-semibold text-gold-300 hover:text-gold-200">Contact support</Link>
        </p>
      </div>
    </div>
  );
}
