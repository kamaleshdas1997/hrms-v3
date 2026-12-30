import { randomUUID } from "node:crypto";

import type { Sql } from "postgres";

import { ORG_ADMIN_ROLE } from "@/lib/permissions";
import type { LoginAdmin } from "@/server/auth/login-admin";
import { newTempPassword, tempPasswordExpiry } from "@/server/auth/temp-password";
import type { OrgMigration } from "./org-migrations";
import { type NewOrg, newOrgSchema, provisionOrg } from "./provision-org";

export type OneTimeLogin = { email: string; password: string };

/**
 * Creates an org and its first admin.
 *
 * The login is created last, inside the database transaction. If it fails, the database
 * rolls back. If the commit fails, the login is removed again.
 */
export async function onboardOrg(
  deps: { admin: Sql; logins: LoginAdmin; migrations: OrgMigration[] },
  input: NewOrg,
  actorAuthUserId: string,
): Promise<{ orgId: string; login: OneTimeLogin }> {
  const org = newOrgSchema.parse(input);
  const email = `admin@${org.domain}`;
  const password = newTempPassword();
  const authUserId = randomUUID();
  let loginCreated = false;

  try {
    const { id } = await provisionOrg(deps.admin, org, deps.migrations, async (tx, created) => {
      const [account] = await tx<{ id: string }[]>`
        insert into platform.accounts
          (auth_user_id, org_id, email, must_change_password, temp_password_expires_at)
        values (${authUserId}, ${created.id}, ${email}, true, ${tempPasswordExpiry()})
        returning id`;
      const [employee] = await tx<{ id: string }[]>`
        insert into employees (account_id, full_name, email)
        values (${account.id}, ${`${org.name} admin`}, ${email})
        returning id`;
      await tx`
        insert into employee_roles (employee_id, role_id)
        select ${employee.id}, id from roles where name = ${ORG_ADMIN_ROLE}`;
      await tx`
        insert into platform.audit_log (actor_auth_user_id, org_id, action, details)
        values (${actorAuthUserId}, ${created.id}, 'org.created',
          ${tx.json({ name: org.name, domain: org.domain })})`;
      await deps.logins.create({ id: authUserId, email, password });
      loginCreated = true;
    });
    return { orgId: id, login: { email, password } };
  } catch (error) {
    if (loginCreated) await deps.logins.remove(authUserId);
    throw error;
  }
}
