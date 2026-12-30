import { sql } from "drizzle-orm";
import type { PostgresJsDatabase } from "drizzle-orm/postgres-js";

import { assertOrgSchemaName } from "./org-schema-name";

export type OrgDb = Parameters<Parameters<PostgresJsDatabase["transaction"]>[0]>[0];

/**
 * Runs `fn` in a transaction that can only reach one org.
 *
 * The transaction switches to the org's own database role and schema. Both settings are
 * local, so they end with the transaction and cannot leak to the next user of a pooled
 * connection. Most code should call `withOrg()`, which also checks the user.
 */
export function runInOrg<T>(
  db: PostgresJsDatabase,
  schemaName: string,
  fn: (tx: OrgDb) => Promise<T>,
): Promise<T> {
  assertOrgSchemaName(schemaName);
  return db.transaction(async (tx) => {
    await tx.execute(
      sql`select set_config('search_path', ${schemaName}, true), set_config('role', ${schemaName}, true)`,
    );
    return fn(tx);
  });
}

/**
 * Leaves the org for one step inside its transaction, to update the shared `platform`
 * tables together with org data. Always limit the queries in `fn` to the current org.
 */
export async function asPlatform<T>(
  tx: OrgDb,
  schemaName: string,
  fn: () => Promise<T>,
): Promise<T> {
  assertOrgSchemaName(schemaName);
  await tx.execute(sql`select set_config('role', 'none', true)`);
  const result = await fn();
  // Not in a finally block: after an error the transaction is over and accepts no commands.
  await tx.execute(sql`select set_config('role', ${schemaName}, true)`);
  return result;
}
