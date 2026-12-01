import type { NextConfig } from "next"

// Applied to every page, including `next dev`. The Caddy proxy sets the same
// headers in Docker. No Content-Security-Policy yet: Next.js injects inline
// scripts, so a policy needs nonces and careful testing first.
const securityHeaders = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  {
    key: "Permissions-Policy",
    value: "camera=(), microphone=(), geolocation=(), payment=(), usb=()",
  },
]

const nextConfig: NextConfig = {
  // Stop `next dev` from writing AGENTS.md when it runs inside an AI agent
  agentRules: false,
  poweredByHeader: false,
  async headers() {
    return [{ source: "/:path*", headers: securityHeaders }]
  },
}

export default nextConfig
