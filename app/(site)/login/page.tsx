import Link from "next/link";
import { redirect } from "next/navigation";
import type { Metadata } from "next";
import { LoginForm } from "./LoginForm";
import { getMe } from "@/lib/session";

export const metadata: Metadata = { title: "Log in" };

export default async function LoginPage(props: PageProps<"/login">) {
  const sp = await props.searchParams;
  if (await getMe()) redirect("/dashboard");
  const next = typeof sp.next === "string" && sp.next.startsWith("/") && !sp.next.startsWith("//") ? sp.next : "/dashboard";
  return (
    <div className="wrap flex justify-center py-14 md:py-24">
      <div className="w-full max-w-md">
        <h1 className="text-center text-4xl">Log in</h1>
        <p className="mt-3 text-center text-mist">For Premium members. Free tools don’t need an account.</p>
        <div className="glass mt-8 p-6 sm:p-7"><LoginForm next={next} /></div>
        <p className="mt-6 text-center text-sm text-mist">New here? <Link href="/register?plan=premium" className="font-semibold text-gold-300 hover:text-gold-200">Choose Premium and register</Link></p>
      </div>
    </div>
  );
}
