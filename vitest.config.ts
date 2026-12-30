import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: { alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) } },
  test: {
    include: ["tests/**/*.test.ts"],
    hookTimeout: 30_000,
    // The database tests share one app login, which each file sets up again.
    fileParallelism: false,
  },
});
