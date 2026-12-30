import { connectAdmin } from "@/server/db/connection";
import { setupDatabase } from "@/server/provisioning/setup-database";
import { requireEnv } from "./env";

const admin = connectAdmin(requireEnv("DATABASE_ADMIN_URL"));
try {
  await setupDatabase(admin, requireEnv("APP_DB_PASSWORD"));
  console.log("Platform schema and app login are ready.");
} finally {
  await admin.end();
}
