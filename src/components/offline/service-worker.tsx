"use client";

import { useEffect } from "react";

/**
 * Registers the service worker (public/sw.js) that lets boards open
 * offline. Only in production builds: in development it would keep serving
 * old code.
 */
export function ServiceWorker() {
  useEffect(() => {
    if (
      process.env.NODE_ENV !== "production" ||
      !("serviceWorker" in navigator)
    )
      return;
    const register = () =>
      void navigator.serviceWorker
        .register("/sw.js", { scope: "/" })
        .catch(() => {});
    // After the page has loaded, so it doesn't compete with it.
    if (document.readyState === "complete") register();
    else {
      window.addEventListener("load", register, { once: true });
      return () => window.removeEventListener("load", register);
    }
  }, []);
  return null;
}
