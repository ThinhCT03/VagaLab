import type { NextConfig } from "next";

// Static export only: no runtime Next server, API handlers, ISR or image optimizer.
// Dynamic routes (/t/*, /api/*) are served by the Worker in worker/index.ts.
const nextConfig: NextConfig = {
  output: "export",
  trailingSlash: false,
  images: { unoptimized: true },
  poweredByHeader: false,
  reactStrictMode: true,
};

export default nextConfig;
