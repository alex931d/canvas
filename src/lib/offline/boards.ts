/*
 * Which boards this device has opened, so the offline page (/offline) can
 * list the ones it can still open. Kept in localStorage; the saved pages
 * themselves are the service worker's (public/sw.js).
 */

export type OfflineBoard = { href: string; title: string; at: number };

const KEY = "canvas-offline-boards";
const MOST = 40;
/** The service worker's cache of pages (public/sw.js). */
export const PAGES_CACHE = "canvas-pages-v1";
export const PICTURES_CACHE = "canvas-pictures-v1";

export function recentBoards(): OfflineBoard[] {
  try {
    const list = JSON.parse(localStorage.getItem(KEY) ?? "[]");
    return Array.isArray(list)
      ? list.filter(
          (b) => typeof b?.href === "string" && typeof b?.title === "string",
        )
      : [];
  } catch {
    return [];
  }
}

/** Remember a board as opened here (most recent first). */
export function rememberBoard(href: string, title: string) {
  try {
    const list = [
      { href, title: title.trim() || "Untitled", at: Date.now() },
      ...recentBoards().filter((b) => b.href !== href),
    ];
    localStorage.setItem(KEY, JSON.stringify(list.slice(0, MOST)));
  } catch {
    // Storage full or blocked: the board still works, it just isn't listed offline.
  }
}

/** The remembered boards whose pages this device really has. */
export async function boardsOnThisDevice(): Promise<OfflineBoard[]> {
  if (typeof caches === "undefined") return [];
  const out: OfflineBoard[] = [];
  for (const b of recentBoards()) {
    if (
      await caches
        .match(new URL(b.href, location.origin).href, {
          cacheName: PAGES_CACHE,
        })
        .catch(() => null)
    )
      out.push(b);
  }
  return out;
}

/** On sign-out: the account's saved pages, pictures and list leave this device. */
export async function forgetAccountOffline() {
  try {
    localStorage.removeItem(KEY);
  } catch {}
  try {
    navigator.serviceWorker?.controller?.postMessage({
      type: "forget-account",
    });
    if (typeof caches !== "undefined")
      await Promise.all([
        caches.delete(PAGES_CACHE),
        caches.delete(PICTURES_CACHE),
      ]);
  } catch {}
}
