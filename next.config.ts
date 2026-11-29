import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Cache Components = the Next 16 model for PPR. Static shells are prerendered,
  // dynamic pieces (cart badge, stock) stream in behind <Suspense>.
  cacheComponents: true,
  partialPrefetching: true,
  images: {
    // Product media lives in object storage behind a CDN, never in Postgres.
    remotePatterns: [
      { protocol: "https", hostname: "**" },
    ],
  },
};

export default nextConfig;
