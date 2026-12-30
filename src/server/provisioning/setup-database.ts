import path from "node:path";

import { drizzle } from "drizzle-orm/postgres-js";
import { migrate } from "drizzle-orm/postgres-js/migrator";
import type { Sql } from "postgres";

import { connectAdmin } from "@/server/db/connection";

/** The login the running app uses. It can read platform, and one org at a time. */
export const APP_ROLE = "hrms_app";

/** Creates or updates the platform schema and the app's database login. Safe to run again. */
export async function setupDatabase(adminUrl: string, appPassword: string) {
  // Drizzle changes how its client writes dates and JSON, so give it one of its own.
  const migrator = connectAdmin(adminUrl);
  try {
    await migrate(drizzle({ client: migrator }), {
      migrationsFolder: path.join(process.cwd(), "src/db/platform/migrations"),
    });
  } finally {
    await migrator.end();
  }

  const admin = connectAdmin(adminUrl);
  try {
    await grantAppAccess(admin, appPassword);
  } finally {
    await admin.end();
  }
}

async function grantAppAccess(admin: Sql, appPassword: string) {
  await admin.begin(async (tx) => {
    const [found] = await tx`select 1 from pg_roles where rolname = ${APP_ROLE}`;
    if (!found) await tx`create role ${tx(APP_ROLE)} noinherit`;
    const [{ statement }] = await tx<{ statement: string }[]>`
      select format('alter role %I login noinherit password %L', ${APP_ROLE}::text, ${appPassword}::text) as statement`;
    await tx.unsafe(statement);

    await tx`revoke all on schema platform from public`;
    await tx`grant usage on schema platform to ${tx(APP_ROLE)}`;
    await tx`grant select, insert, update on all tables in schema platform to ${tx(APP_ROLE)}`;
    // The app can add audit entries but never change them, and cannot make super admins.
    await tx`revoke update on platform.audit_log from ${tx(APP_ROLE)}`;
    await tx`revoke insert, update on platform.super_admins from ${tx(APP_ROLE)}`;
  });
}
