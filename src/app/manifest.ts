import type { MetadataRoute } from "next";

/** Lets people add the site to their home screen with its own icon and colors. */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Studiables",
    short_name: "Studiables",
    description: "An infinite canvas for notes and math, saved as you draw.",
    start_url: "/",
    display: "standalone",
    background_color: "#f8f4f0",
    theme_color: "#277c78",
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/icon.svg", sizes: "any", type: "image/svg+xml" },
    ],
  };
}
