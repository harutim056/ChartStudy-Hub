import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: "export",
  basePath: "/ChartStudy-Hub",
  cacheComponents: false,
  partialPrefetching: false,
  assetPrefix: "/ChartStudy-Hub/",
  images: {
    unoptimized: true,
  },
  /* config options here */
  experimental: {
    agentFeedback: true,
  },
  allowedDevOrigins : ["192.168.11.20"],
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
