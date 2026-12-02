import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Emits .next/standalone: a minimal server.js plus only the node_modules it
  // actually uses, so the Docker runtime image needs no install step.
  output: "standalone",

  // Keep node-postgres and Prisma's pg driver adapter external on the server
  // rather than letting Turbopack bundle Node TCP/TLS internals.
  serverExternalPackages: ["pg", "@prisma/adapter-pg"],

  // By default `next dev` writes a managed block into AGENTS.md when it detects
  // an AI coding agent. AGENTS.md is owned by Luke and agents must not edit it,
  // so the dev server must not edit it on their behalf either.
  agentRules: false,

  async headers() {
    return [
      {
        source: "/(.*)",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "X-Frame-Options", value: "DENY" },
          {
            key: "Permissions-Policy",
            value: "camera=(), microphone=(), geolocation=()",
          },
        ],
      },
      // Sample files never change at a given path: new samples go in a new
      // versioned folder (v2) rather than over the old files. So browsers and
      // Cloudflare may cache them for a year without checking back.
      {
        source: "/samples/:path*",
        headers: [
          {
            key: "Cache-Control",
            value: "public, max-age=31536000, immutable",
          },
        ],
      },
    ];
  },
};

export default nextConfig;
