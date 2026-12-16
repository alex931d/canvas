import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // The Docker image (Dockerfile) builds with NEXT_OUTPUT=standalone: .next/standalone
  // is then the server with only the files it needs. Other builds stay as they
  // were, for `npm start`.
  output: process.env.NEXT_OUTPUT === "standalone" ? "standalone" : undefined,
  cacheComponents: true,
  partialPrefetching: true,
  // The Redis client for rate limits (src/lib/redis.ts) runs as plain Node, unbundled.
  serverExternalPackages: ["ioredis"],
  experimental: {
    serverActions: {
      bodySizeLimit: "8mb",
    },
    // src/proxy.ts runs before every request, and Next keeps only this much
    // of a request body for it. Video uploads are up to 50 MB (see
    // MAX_VIDEO_BYTES); the default 10 MB would cut them off.
    proxyClientMaxBodySize: "52mb",
  },
  // The pictures and clips in public/ keep their names when they change, so
  // they can't be cached for ever; a day, then refreshed in the background
  // for a month, saves every repeat visit from fetching them again.
  async headers() {
    const cached = [
      { key: "Cache-Control", value: "public, max-age=86400, stale-while-revalidate=2592000" },
    ];
    return [
      ...["/covers/:path*", "/features/:path*", "/icons/:path*", "/pixel/:path*", "/lua/:path*"].map((source) => ({
        source,
        headers: cached,
      })),
      // The offline service worker: always checked for a new version.
      { source: "/sw.js", headers: [{ key: "Cache-Control", value: "no-cache" }] },
    ];
  },
  turbopack: {
    // wasmoon (Lua for the physics lab's worker) has a Node-only branch that imports "module": never taken in a browser.
    resolveAlias: {
      module: { browser: "./src/lib/lab/custom/empty-module.ts" },
    },
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
