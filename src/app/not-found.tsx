import Link from "next/link";
import { Footer } from "@/components/Footer";
import { SiteHeader } from "@/components/SiteHeader";

export default function NotFound() {
  return (
    <div className="flex min-h-screen flex-col">
      <SiteHeader />
      <main className="flex-1 bg-sand">
        <div className="page py-12 md:py-20">
          <h1 className="title">We can&apos;t find that page</h1>
          <p className="mt-3 text-[1.1875rem]">The link may be old or mistyped.</p>
          <Link href="/" className="btn mt-6">Go to the homepage</Link>
        </div>
      </main>
      <Footer />
    </div>
  );
}
