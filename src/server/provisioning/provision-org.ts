import type { Sql, TransactionSql } from "postgres";
import { z } from "zod";

import { DEFAULT_ROLES } from "@/lib/permissions";
import { newOrgSchemaName } from "@/server/db/org-schema-name";
import { type OrgMigration, migrateOrg } from "./org-migrations";
import { APP_ROLE } from "./setup-database";

export const newOrgSchema = z.object({
  name: z.string().trim().min(2).max(120),
  contactEmail: z.string().trim().toLowerCase().pipe(z.email()),
  domain: z
    .string()
    .trim()
    .toLowerCase()
    .regex(/^(?=.{4,253}$)([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/, {
      error: "Enter a domain such as example.com",
    }),
});

export type NewOrg = z.input<typeof newOrgSchema>;
export type ProvisionedOrg = { id: string; schemaName: string };

/**
 * Creates an org: its platform record, database role, schema, tables and default roles.
 * It is one transaction, so a failure leaves nothing behind. `extra` runs inside the same
 * transaction, with search_path set to the new org.
 */
export async function provisionOrg(
  admin: Sql,
  input: NewOrg,
  migrations: OrgMigration[],
  extra?: (tx: TransactionSql, org: ProvisionedOrg) => Promise<void>,
): Promise<ProvisionedOrg> {
  const { name, contactEmail, domain } = newOrgSchema.parse(input);
  const schemaName = newOrgSchemaName();

  return admin.begin(async (tx) => {
    const [{ id }] = await tx<{ id: string }[]>`
      insert into platform.organizations (name, contact_email, domain, schema_name)
      values (${name}, ${contactEmail}, ${domain}, ${schemaName})
      returning id`;

    await tx`create role ${tx(schemaName)} nologin noinherit`;
    // Lets the app switch to this role. The app role does not inherit, so it has no
    // access to the org until it switches.
    await tx`grant ${tx(schemaName)} to ${tx(APP_ROLE)}`;
    await tx`create schema ${tx(schemaName)}`;
    await migrateOrg(tx, schemaName, migrations);

    for (const role of DEFAULT_ROLES) {
      const [created] = await tx<{ id: string }[]>`
        insert into roles (name, description, is_locked)
        values (${role.name}, ${role.description}, ${role.isLocked})
        returning id`;
      await tx`insert into role_permissions ${tx(
        role.permissions.map((permission) => ({ role_id: created.id, permission })),
      )}`;
    }

    const org = { id, schemaName };
    await extra?.(tx, org);
    return org;
  }) as Promise<ProvisionedOrg>;
}
