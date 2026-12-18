import type { Metadata } from "next";
import Link from "next/link";
import { Button } from "@/components/kit";

export const metadata: Metadata = { title: "Page not found", robots: { index: false } };

/** Any address that isn't a page (and pages that call notFound() without their own). */
export default function NotFound() {
  return (
    <main className="grid flex-1 place-items-center px-6 py-16">
      <div className="max-w-sm rounded-xl bg-card p-8">
        <h1 className="headline text-[32px] leading-tight">This page doesn&rsquo;t exist</h1>
        <p className="mt-2 text-sm text-muted-foreground">It may have moved, or the link is wrong.</p>
        <div className="mt-6 grid gap-2">
          <Button asChild size="xl" full>
            <Link href="/">Go to Studiables</Link>
          </Button>
          <Button asChild size="xl" full variant="secondary">
            <Link href="/tools">Free study tools</Link>
          </Button>
        </div>
      </div>
    </main>
  );
}
