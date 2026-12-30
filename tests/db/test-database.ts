import { randomBytes } from "node:crypto";

import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";

import { connectAdmin, connectApp } from "@/server/db/connection";
import { APP_ROLE, setupDatabase } from "@/server/provisioning/setup-database";

const SERVER = process.env.TEST_DATABASE_URL ?? "postgres://hrms_owner:owner@localhost:5432/postgres";
const APP_PASSWORD = "app";

/**
 * Creates a throwaway database on a local Postgres. The owner only needs CREATEDB and
 * CREATEROLE, like Supabase's postgres user, so the tests do not depend on superuser rights.
 */
export async function createTestDatabase() {
  if (!["localhost", "127.0.0.1"].includes(new URL(SERVER).hostname)) {
    throw new Error("Tests only run against a local Postgres");
  }
  const name = `hrms_test_${randomBytes(6).toString("hex")}`;
  const server = postgres(SERVER, { max: 1 });
  await server`create database ${server(name)}`;

  const adminUrl = new URL(SERVER);
  adminUrl.pathname = `/${name}`;
  const appUrl = new URL(adminUrl);
  appUrl.username = APP_ROLE;
  appUrl.password = APP_PASSWORD;

  await setupDatabase(adminUrl.href, APP_PASSWORD);
  const admin = connectAdmin(adminUrl.href);
  // One connection, so every test also proves nothing leaks between transactions.
  const app = connectApp(appUrl.href, 1);
  const second = connectApp(appUrl.href, 1);

  return {
    admin,
    db: drizzle({ client: app }),
    /** A second connection, for tests where two people act at the same time. */
    otherDb: drizzle({ client: second }),
    async drop() {
      const orgs = await admin<{ schema_name: string }[]>`
        select schema_name from platform.organizations`;
      await app.end();
      await second.end();
      await admin.end();
      await server`drop database ${server(name)}`;
      for (const { schema_name } of orgs) await server`drop role ${server(schema_name)}`;
      await server.end();
    },
  };
}
