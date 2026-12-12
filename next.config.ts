import type { NextConfig } from "next";

// Without these two settings `next dev` writes its own blocks into AGENTS.md,
// which only the human edits (docs/01-architecture/stack.md).
const nextConfig: NextConfig = {
  agentRules: false,
  experimental: { agentUpgrade: false },
  async redirects() {
    return [
      { source: "/landing", destination: "/", permanent: true },
      { source: "/edit", destination: "/app/edit", permanent: true },
      {
        source: "/",
        has: [
          { type: "query", key: "anchorType" },
          { type: "query", key: "anchorId" },
        ],
        destination: "/app",
        permanent: true,
      },
    ];
  },
};

export default nextConfig;
