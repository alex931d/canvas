import type { Metadata } from "next";
import Script from "next/script";
import "@fontsource-variable/public-sans/wght.css";
import "@fontsource/caveat/500.css";
import "@fontsource-variable/inter/wght.css";
import "@fontsource-variable/eb-garamond/wght.css";
import "@fontsource-variable/eb-garamond/wght-italic.css";
import "@fontsource-variable/jetbrains-mono/wght.css";
import "./globals.css";
import { SIDEBAR_KEY } from "@/components/app-sidebar-key";
import { TipProvider, Toaster } from "@/components/kit";
import { MotionProvider } from "@/components/motion/provider";
import { ServiceWorker } from "@/components/offline/service-worker";
import { THEME_SCRIPT } from "@/lib/theme-script";

export const metadata: Metadata = {
  // Absolute canonical and social links in production (APP_URL); relative ones otherwise.
  ...(process.env.APP_URL ? { metadataBase: new URL(process.env.APP_URL) } : {}),
  title: { default: "Studiables", template: "%s · Studiables" },
  description: "An infinite canvas for notes and math, saved to Postgres as you draw.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    // data-sidebar is set before the first paint (below), so React leaves it be.
    <html lang="en" className="h-full" suppressHydrationWarning>
      <head>
        {/* A minimized menu (src/components/app-sidebar.tsx) applies before anything is drawn. */}
        <script
          dangerouslySetInnerHTML={{
            __html: `try{if(localStorage.getItem("${SIDEBAR_KEY}")==="1")document.documentElement.dataset.sidebar="collapsed"}catch(e){}`,
          }}
        />
        {/* Light or dark (src/lib/theme.ts), also before anything is drawn. */}
        <script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} />
      </head>
      <body className="flex min-h-full flex-col">
        <MotionProvider>
          <TipProvider>{children}</TipProvider>
        </MotionProvider>
        <Toaster />
        <ServiceWorker />
        {/* Analytics (Umami): empty until UMAMI_WEBSITE_ID is set on the server. */}
        <Script src="/analytics.js" strategy="afterInteractive" />
      </body>
    </html>
  );
}
