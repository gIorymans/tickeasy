import type { NextConfig } from "next";
import createNextIntlPlugin from "next-intl/plugin";

const withNextIntl = createNextIntlPlugin("./src/i18n/request.ts");

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  images: {
    // 75 is the default for posters; 90 keeps the text on partner banners sharp.
    qualities: [75, 90],
    // Event banners are served from object storage (MinIO on the dev host).
    remotePatterns: [
      { protocol: "http", hostname: "tickeasy-dev", port: "9000", pathname: "/**" },
      { protocol: "http", hostname: "100.101.224.112", port: "9000", pathname: "/**" },
      // Local MinIO, the host of the public event fixtures.
      ...(process.env.NODE_ENV === "development" ? [{ protocol: "http" as const, hostname: "localhost", port: "9000", pathname: "/**" }] : []),
      // Load-test fixtures (docs/04-testing/scripts/seed-s1-catalog-load.js) use this unresolvable host;
      // allowing it in dev makes the optimizer fail the fetch so EventPoster shows its fallback block.
      ...(process.env.NODE_ENV === "development" ? [{ protocol: "https" as const, hostname: "example.invalid", pathname: "/**" }] : []),
    ],
    // The dev host resolves to a Tailscale (private) IP, which Next blocks by default against SSRF.
    dangerouslyAllowLocalIP: process.env.NODE_ENV === "development",
  },
  experimental: {
    // The root layout sits under `[locale]`, so unmatched URLs need `app/global-not-found.tsx`.
    globalNotFound: true,
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default withNextIntl(nextConfig);
