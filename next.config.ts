import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // rooms reuse the same scans and furniture: keep them instead of asking the
  // server about every file on every visit
  headers: async () => [
    {
      source: "/:dir(textures|skies|models|epochs|fonts)/:file*",
      headers: [{ key: "Cache-Control", value: "public, max-age=604800, stale-while-revalidate=31536000" }],
    },
  ],
  images: {
    remotePatterns: [
      { protocol: "https", hostname: "upload.wikimedia.org" },
      { protocol: "https", hostname: "commons.wikimedia.org" },
    ],
  },
};

export default nextConfig;
