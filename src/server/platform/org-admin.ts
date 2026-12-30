import { and, count, desc, eq, sql } from "drizzle-orm";
import type { PostgresJsDatabase } from "drizzle-orm/postgres-js";

import { accounts, organizations, platformAuditLog } from "@/db/platform/schema";
import type { LoginAdmin } from "@/server/auth/login-admin";
import { newTempPassword, tempPasswordExpiry } from "@/server/auth/temp-password";
import type { OneTimeLogin } from "@/server/provisioning/onboard-org";

/** Super admin operations on existing orgs. Callers must check requireSuperAdmin() first. */

export function listOrgs(db: PostgresJsDatabase) {
  return db
    .select({
      id: organizations.id,
      name: organizations.name,
      domain: organizations.domain,
      status: organizations.status,
      createdAt: organizations.createdAt,
      logins: count(accounts.id),
    })
    .from(organizations)
    .leftJoin(accounts, and(eq(accounts.orgId, organizations.id), eq(accounts.status, "active")))
    .groupBy(organizations.id)
    .orderBy(desc(organizations.createdAt));
}

export async function getOrg(db: PostgresJsDatabase, id: string) {
  const [org] = await db.select().from(organizations).where(eq(organizations.id, id));
  if (!org) return null;
  const log = await db
    .select()
    .from(platformAuditLog)
    .where(eq(platformAuditLog.orgId, id))
    .orderBy(desc(platformAuditLog.createdAt))
    .limit(20);
  return { ...org, adminEmail: `admin@${org.domain}`, log };
}

export async function setOrgStatus(
  db: PostgresJsDatabase,
  id: string,
  status: "active" | "suspended",
  actorAuthUserId: string,
) {
  await db.transaction(async (tx) => {
    const changed = await tx
      .update(organizations)
      .set({ status })
      .where(and(eq(organizations.id, id), sql`${organizations.status} <> ${status}`))
      .returning({ id: organizations.id });
    if (!changed.length) return;
    await tx.insert(platformAuditLog).values({
      actorAuthUserId,
      orgId: id,
      action: status === "active" ? "org.reactivated" : "org.suspended",
    });
  });
}

/** Issues a new one-time password for the org's first admin and shuts out old sessions. */
export async function resetOrgAdmin(
  db: PostgresJsDatabase,
  logins: LoginAdmin,
  orgId: string,
  actorAuthUserId: string,
): Promise<OneTimeLogin | null> {
  const password = newTempPassword();
  return db.transaction(async (tx) => {
    const [account] = await tx
      .select({ id: accounts.id, authUserId: accounts.authUserId, email: accounts.email })
      .from(accounts)
      .innerJoin(organizations, eq(organizations.id, accounts.orgId))
      .where(and(eq(organizations.id, orgId), sql`${accounts.email} = 'admin@' || ${organizations.domain}`));
    if (!account) return null;

    await tx
      .update(accounts)
      .set({ mustChangePassword: true, tempPasswordExpiresAt: tempPasswordExpiry() })
      .where(eq(accounts.id, account.id));
    await tx.insert(platformAuditLog).values({
      actorAuthUserId,
      orgId,
      action: "org.admin_password_reset",
      details: { email: account.email },
    });
    await logins.setPassword(account.authUserId, password);
    return { email: account.email, password };
  });
}
