import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import path from "node:path";

import type { Sql, TransactionSql } from "postgres";

import { assertOrgSchemaName } from "@/server/db/org-schema-name";

export type OrgMigration = { tag: string; hash: string; statements: string[] };

const FOLDER = path.join(process.cwd(), "src/db/org/migrations");

/**
 * Drizzle writes foreign keys as REFERENCES "public"."table". Removing the schema lets
 * search_path resolve the table inside the org instead.
 */
export function toOrgSql(sql: string) {
  const result = sql.replaceAll('"public".', "");
  if (/\bpublic\b"?\s*\./i.test(result)) {
    throw new Error("Org migration still names the public schema");
  }
  return result;
}

export async function loadOrgMigrations(folder = FOLDER): Promise<OrgMigration[]> {
  const journal = JSON.parse(await readFile(path.join(folder, "meta/_journal.json"), "utf8")) as {
    entries: { idx: number; tag: string }[];
  };
  return Promise.all(
    journal.entries
      .toSorted((a, b) => a.idx - b.idx)
      .map(async ({ tag }) => {
        const source = await readFile(path.join(folder, `${tag}.sql`), "utf8");
        return {
          tag,
          hash: createHash("sha256").update(source).digest("hex"),
          statements: toOrgSql(source)
            .split("--> statement-breakpoint")
            .map((s) => s.trim())
            .filter(Boolean),
        };
      }),
  );
}

/** Applies missing migrations to one org. The caller's transaction makes it all or nothing. */
export async function migrateOrg(
  tx: TransactionSql,
  schemaName: string,
  migrations: OrgMigration[],
): Promise<string[]> {
  assertOrgSchemaName(schemaName);
  await tx`select pg_advisory_xact_lock(hashtext(${schemaName}))`;
  await tx`select set_config('search_path', ${schemaName}, true)`;
  await tx`
    create table if not exists _migrations (
      tag text primary key,
      hash text not null,
      applied_at timestamptz not null default now()
    )`;

  const rows = await tx<{ tag: string; hash: string }[]>`select tag, hash from _migrations`;
  const done = new Map(rows.map((r) => [r.tag, r.hash]));
  const applied: string[] = [];

  for (const migration of migrations) {
    const previous = done.get(migration.tag);
    if (previous) {
      if (previous !== migration.hash) {
        throw new Error(`Migration ${migration.tag} was edited after it was applied`);
      }
      continue;
    }
    for (const statement of migration.statements) await tx.unsafe(statement);
    await tx`insert into _migrations (tag, hash) values (${migration.tag}, ${migration.hash})`;
    applied.push(migration.tag);
  }

  // Tables added by a migration need grants too, so repeat this every time.
  const org = tx(schemaName);
  await tx`grant usage on schema ${org} to ${org}`;
  await tx`grant select, insert, update, delete on all tables in schema ${org} to ${org}`;
  await tx`grant usage on all sequences in schema ${org} to ${org}`;
  await tx`revoke insert, update, delete on _migrations from ${org}`;
  // History is only ever added to.
  const [{ hasAudit }] = await tx<{ hasAudit: boolean }[]>`
    select to_regclass('audit_log') is not null as "hasAudit"`;
  if (hasAudit) await tx`revoke update, delete on audit_log from ${org}`;

  return applied;
}

export type MigrationResult = { schemaName: string; applied: string[]; error?: unknown };

/** Migrates every org, each in its own transaction. One failure does not stop the rest. */
export async function migrateAllOrgs(
  admin: Sql,
  migrations: OrgMigration[],
): Promise<MigrationResult[]> {
  const orgs = await admin<{ schema_name: string }[]>`
    select schema_name from platform.organizations order by created_at`;
  const results: MigrationResult[] = [];
  for (const { schema_name: schemaName } of orgs) {
    try {
      const applied = await admin.begin((tx) => migrateOrg(tx, schemaName, migrations));
      results.push({ schemaName, applied });
    } catch (error) {
      results.push({ schemaName, applied: [], error });
    }
  }
  return results;
}
