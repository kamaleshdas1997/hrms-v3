import { setupDatabase } from "@/server/provisioning/setup-database";
import { requireEnv } from "./env";

// The hrms_app password lives in DATABASE_TRANSACTION_POOL_URL, so it is set in one place only.
const appPassword = decodeURIComponent(new URL(requireEnv("DATABASE_TRANSACTION_POOL_URL")).password);
if (!appPassword) throw new Error("DATABASE_TRANSACTION_POOL_URL has no password for the app login.");

await setupDatabase(requireEnv("DATABASE_DIRECT_URL"), appPassword);
console.log("Platform schema and app login are ready.");
