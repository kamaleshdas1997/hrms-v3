import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Onboarding an org reads these files at run time, so hosted builds must include them.
  outputFileTracingIncludes: { "/admin/**": ["./src/db/org/migrations/**/*"] },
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
