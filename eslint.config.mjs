import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

export default defineConfig([
  ...nextVitals,
  ...nextTs,
  globalIgnores([".next/**", "out/**", "build/**", "next-env.d.ts"]),
  {
    // Org data is reached only through withOrg(), so no permission check can be skipped.
    files: ["src/**/*.{ts,tsx}"],
    ignores: ["src/server/**"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          paths: [{ name: "postgres", message: "Use withOrg() from @/server/org/with-org." }],
          patterns: [
            {
              group: ["@/server/db/*", "**/server/db/*", "drizzle-orm/postgres-js*"],
              message: "Use withOrg() from @/server/org/with-org.",
            },
          ],
        },
      ],
    },
  },
]);
