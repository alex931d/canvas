"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { EditorSkeleton } from "@/components/editor/browser-editor";
import { Button } from "@/components/kit";
import { BrowserLibrary } from "@/lib/local-store/library";

/**
 * The drawing being made for this visit. Shared, so React running the effect
 * twice in development still makes one; cleared once it opens, so the next
 * visit makes a new one.
 */
let pending: Promise<{ id: string }> | null = null;

/** Long enough for a slow disk; past it, saving in this browser isn't working. */
const GIVE_UP_MS = 15_000;

/** "Start drawing": a new drawing in this browser, opened straight away. */
export default function NewBrowserDrawingPage() {
  const router = useRouter();
  const [failed, setFailed] = useState(false);

  // No "already started" ref: Next keeps this page alive after it's left and
  // runs the effect again on the next visit, so a ref would stay set and the
  // second "Start drawing" would wait forever.
  useEffect(() => {
    let active = true;
    const making = (pending ??= BrowserLibrary.shared.create());
    const timer = setTimeout(() => {
      if (pending === making) pending = null;
      if (active) setFailed(true);
    }, GIVE_UP_MS);
    making.then(
      (drawing) => {
        clearTimeout(timer);
        if (!active) return; // the next run of the effect opens it
        if (pending === making) pending = null;
        router.replace(`/local/${drawing.id}`);
      },
      () => {
        clearTimeout(timer);
        if (pending === making) pending = null;
        if (active) setFailed(true);
      },
    );
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [router]);

  if (!failed) return <EditorSkeleton />;
  return (
    <main className="grid min-h-dvh place-items-center p-6">
      <div className="max-w-md rounded-xl bg-card p-8 text-center">
        <h1 className="headline text-[32px] leading-tight">This browser can&rsquo;t save drawings</h1>
        <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
          Its storage may be turned off (private windows in some browsers do that) or full. Try another window, or
          get the membership to keep drawings in an account.
        </p>
        <Button asChild className="mt-6">
          <Link href="/pricing">See the membership</Link>
        </Button>
      </div>
    </main>
  );
}
