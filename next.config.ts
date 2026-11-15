import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Emits .next/standalone: a minimal server.js plus only the node_modules it
  // actually uses, so the Docker runtime image needs no install step.
  output: "standalone",

  // By default `next dev` writes a managed block into AGENTS.md when it detects
  // an AI coding agent. AGENTS.md is owned by Luke and agents must not edit it,
  // so the dev server must not edit it on their behalf either.
  agentRules: false,
};

export default nextConfig;
