import type { NextConfig } from "next";

// Without these two settings `next dev` writes its own blocks into AGENTS.md,
// which only the human edits (docs/01-architecture/stack.md).
const nextConfig: NextConfig = {
  agentRules: false,
  experimental: { agentUpgrade: false },
};

export default nextConfig;
