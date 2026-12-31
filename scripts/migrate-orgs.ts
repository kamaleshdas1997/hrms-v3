import { connectAdmin } from "@/server/db/connection";
import { loadOrgMigrations, migrateAllOrgs } from "@/server/provisioning/org-migrations";
import { requireEnv } from "./env";

const admin = connectAdmin(requireEnv("DATABASE_DIRECT_URL"));
try {
  const results = await migrateAllOrgs(admin, await loadOrgMigrations());
  for (const { schemaName, applied, error } of results) {
    if (error) console.error(`${schemaName}: failed, left unchanged.`, error);
    else console.log(`${schemaName}: ${applied.length ? applied.join(", ") : "up to date"}`);
  }
  const failed = results.filter((r) => r.error).length;
  console.log(`${results.length - failed} of ${results.length} orgs are up to date.`);
  if (failed) process.exitCode = 1;
} finally {
  await admin.end();
}
