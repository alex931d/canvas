import type { Metadata } from "next";
import { OfflineBoards } from "@/components/offline/offline-boards";

/*
 * What the service worker (public/sw.js) shows for a page that can't load
 * without a connection: the boards this device can still open.
 */

export const metadata: Metadata = {
  title: "Offline",
  robots: { index: false },
};

export default function OfflinePage() {
  return (
    <main className="mx-auto grid w-full max-w-xl flex-1 content-center gap-6 px-5 py-16">
      <OfflineBoards />
    </main>
  );
}
