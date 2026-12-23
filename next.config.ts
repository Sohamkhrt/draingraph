import type { NextConfig } from "next";

// A static export has no server, so response headers live in vercel.json
// (Next's headers() is ignored with output: "export").
const nextConfig: NextConfig = {
  output: "export",
  reactStrictMode: true,
  poweredByHeader: false,
  images: { unoptimized: true },
};

export default nextConfig;
