"use client";

import { RefreshCw, WifiOff } from "lucide-react";
import { useEffect, useState } from "react";
import { Button } from "@/components/kit";
import { boardsOnThisDevice, type OfflineBoard } from "@/lib/offline/boards";

const ago = (t: number) => {
  const m = Math.round((Date.now() - t) / 60000);
  if (m < 1) return "just now";
  if (m < 60) return `${m} min ago`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h} h ago`;
  return new Date(t).toLocaleDateString();
};

/** The offline page's body: what can still be opened, and a way back once online. */
export function OfflineBoards() {
  const [boards, setBoards] = useState<OfflineBoard[] | null>(null);
  const [online, setOnline] = useState(true);

  useEffect(() => {
    let alive = true;
    void boardsOnThisDevice().then((b) => alive && setBoards(b));
    const update = () => setOnline(navigator.onLine);
    update();
    window.addEventListener("online", update);
    window.addEventListener("offline", update);
    return () => {
      alive = false;
      window.removeEventListener("online", update);
      window.removeEventListener("offline", update);
    };
  }, []);

  return (
    <div className="grid gap-6" data-testid="offline-page">
      <div className="grid gap-2">
        <WifiOff className="size-8 text-grey-500" aria-hidden />
        <h1 className="headline text-[36px] leading-tight">
          That page needs a connection
        </h1>
        <p className="text-grey-500">
          Boards you&apos;ve opened on this device still work. Anything you
          change is saved here and syncs when you&apos;re back online.
        </p>
      </div>

      <section aria-labelledby="here" className="grid gap-2">
        <h2 id="here" className="font-semibold">
          On this device
        </h2>
        {boards === null ? null : boards.length ? (
          <ul className="grid gap-2" data-testid="offline-boards">
            {boards.map((b) => (
              <li key={b.href}>
                <a
                  href={b.href}
                  className="box flex items-baseline justify-between gap-3 px-4 py-3 hover:border-grey-900"
                >
                  <span className="truncate font-semibold">{b.title}</span>
                  <span className="shrink-0 text-sm text-grey-500">
                    opened {ago(b.at)}
                  </span>
                </a>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-grey-500" data-testid="offline-none">
            No boards yet. Open a board while you&apos;re online and it will be
            here next time.
          </p>
        )}
        {/* Full page loads, not client navigation: offline, the service worker answers those with the saved pages. */}
        {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
        <a
          href="/local"
          className="text-sm font-semibold underline underline-offset-4"
        >
          Drawings kept in this browser
        </a>
      </section>

      <div className="flex items-center gap-3">
        <Button onClick={() => location.reload()} data-testid="offline-retry">
          <RefreshCw /> Try again
        </Button>
        <span className="text-sm text-grey-500">
          {online
            ? "Your device has a network again: try again to see if it reaches us."
            : "Still offline."}
        </span>
      </div>
    </div>
  );
}
