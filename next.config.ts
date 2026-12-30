import type { NextConfig } from "next";

// `cacheComponents` is left off on purpose. It keeps recently visited pages
// mounted but hidden, and an heir's private values should not stay in memory
// after they leave the values page, especially on a shared family phone.
const nextConfig: NextConfig = {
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
