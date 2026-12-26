import Link from "next/link";

export default function NotFound() {
  return (
    <main className="wrap flex flex-1 flex-col items-center justify-center py-24 text-center">
      <h1 className="text-5xl">Page not found</h1>
      <p className="mt-3 text-mist">The link may be old or mistyped.</p>
      <div className="mt-8 flex gap-3">
        <Link href="/" className="btn btn-gold">Go to the home page</Link>
        <Link href="/tools" className="btn btn-line">Open free tools</Link>
      </div>
    </main>
  );
}
