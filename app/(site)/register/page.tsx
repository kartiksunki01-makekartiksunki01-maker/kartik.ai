import Link from "next/link";
import { redirect } from "next/navigation";
import type { Metadata } from "next";
import { RegisterForm } from "./RegisterForm";
import { getConfig } from "@/lib/config";
import { getMe } from "@/lib/session";

export const metadata: Metadata = { title: "Create your Premium account" };

export default async function RegisterPage(props: PageProps<"/register">) {
  const sp = await props.searchParams;
  if (await getMe()) redirect("/dashboard");
  const cfg = await getConfig();
  const chosen = sp.plan === "premium";
  return (
    <div className="wrap grid gap-10 py-14 md:py-20 lg:grid-cols-[1fr_440px]">
      <div className="max-w-lg">
        <h1 className="text-[2.4rem] leading-tight md:text-5xl">Create your Premium account</h1>
        <p className="mt-4 text-lg text-mist">
          Accounts are only for Premium members. Free tools never need one.
        </p>
        <div className="glass-quiet mt-8 p-5">
          <div className="flex items-center justify-between">
            <span className="font-semibold text-ivory">Premium, monthly</span>
            <span className="font-display text-2xl text-gold-300">₹{cfg.plan.price_inr}</span>
          </div>
          <p className="mt-2 text-sm text-mist">After you register you’ll get a unique User ID and go straight to UPI payment. Premium stays locked until the payment is verified.</p>
        </div>
        <p className="mt-6 text-sm text-mist">Already a member? <Link href="/login" className="font-semibold text-gold-300 hover:text-gold-200">Log in</Link></p>
      </div>
      <div className="glass p-6 sm:p-7">
        {chosen ? (
          <RegisterForm emailMode={cfg.email_mode} />
        ) : (
          <div className="text-center">
            <h2 className="text-2xl">Start with the Paid plan</h2>
            <p className="mt-2 text-mist">Registration opens after you choose Premium.</p>
            <Link href="/register?plan=premium" className="btn btn-gold mt-6 w-full">Choose Premium, ₹{cfg.plan.price_inr} a month</Link>
            <Link href="/tools" className="btn btn-line mt-3 w-full">Use free tools instead</Link>
          </div>
        )}
      </div>
    </div>
  );
}
