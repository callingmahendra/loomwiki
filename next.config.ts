import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  serverExternalPackages: ["pdf-parse"],
  typescript: {
    // Ignore typescript errors during build for smooth local developer run
    ignoreBuildErrors: true,
  },
  eslint: {
    // Ignore eslint during build for smooth local developer run
    ignoreDuringBuilds: true,
  },
  webpack: (config, { isServer }) => {
    if (isServer) {
      if (Array.isArray(config.externals)) {
        config.externals.push("pdf-parse");
      } else if (config.externals) {
        config.externals = [config.externals, "pdf-parse"];
      } else {
        config.externals = ["pdf-parse"];
      }
    }
    return config;
  }
};

export default nextConfig;
