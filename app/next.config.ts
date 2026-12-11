import type { NextConfig } from "next"

const dev = process.env.NODE_ENV === "development"

const nextConfig: NextConfig = {
  // Local development only: a fresh ?dpl= on every start of the dev server, so a browser that kept an old copy of the
  // stylesheet (Safari reused one across reloads without asking the server) has to fetch it again
  deploymentId: dev ? `dev-${Date.now()}` : undefined,
  // Local development only: the dev server keeps one name for its stylesheet while its content changes, and Safari
  // kept showing an old copy after a reload. Never store it. (A production build names its files by their content.)
  async headers() {
    if (!dev) return []
    return [
      {
        source: "/_next/static/:path*",
        headers: [{ key: "Cache-Control", value: "no-store, must-revalidate" }],
      },
    ]
  },
}

export default nextConfig
