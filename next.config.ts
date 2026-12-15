import type { NextConfig } from "next";

// Static export only: no runtime Next server, API handlers, ISR or image optimizer.
// Dynamic routes (/t/*, /api/*) are served by the Worker in worker/index.ts.
//
// VAGALAB_TURBOPACK_ROOT is set only by scripts/isolated-build.mjs, which builds from a generated
// workspace (.build/site) whose src, shared, public and node_modules are junctions to this
// repository. Turbopack then needs the repository as its root. The normal build never sets it.
const turbopackRoot = process.env.VAGALAB_TURBOPACK_ROOT;

const nextConfig: NextConfig = {
  output: "export",
  trailingSlash: false,
  images: { unoptimized: true },
  poweredByHeader: false,
  reactStrictMode: true,
  ...(turbopackRoot ? { turbopack: { root: turbopackRoot } } : {}),
};

export default nextConfig;
