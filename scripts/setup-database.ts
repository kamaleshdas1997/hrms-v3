import { setupDatabase } from "@/server/provisioning/setup-database";
import { requireEnv } from "./env";

await setupDatabase(requireEnv("DATABASE_ADMIN_URL"), requireEnv("APP_DB_PASSWORD"));
console.log("Platform schema and app login are ready.");
