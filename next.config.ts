import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // By default `next dev` writes a managed block into AGENTS.md when it detects
  // an AI coding agent. AGENTS.md is owned by Luke and agents must not edit it,
  // so the dev server must not edit it on their behalf either.
  agentRules: false,
};

export default nextConfig;
