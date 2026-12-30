import { defineConfig } from "drizzle-kit";

export default defineConfig({
  dialect: "postgresql",
  schema: "./src/db/org/schema.ts",
  out: "./src/db/org/migrations",
});
