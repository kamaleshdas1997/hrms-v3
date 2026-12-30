import { eq } from "drizzle-orm";
import type { PostgresJsDatabase } from "drizzle-orm/postgres-js";

import { accounts, organizations, superAdmins } from "@/db/platform/schema";
import { issuedAt } from "./temp-password";

export type OrgInfo = { id: string; name: string; domain: string; schemaName: string };

export type Actor =
  | { kind: "super_admin"; authUserId: string; email: string }
  | { kind: "password_change"; authUserId: string; tempPasswordIssuedAt: Date }
  | { kind: "org"; authUserId: string; accountId: string; org: OrgInfo }
  | { kind: "blocked"; reason: "no_account" | "account_deactivated" | "org_suspended" | "password_expired" };

/** Decides what a logged-in Supabase user may enter. Status is read fresh every time. */
export async function resolveActor(db: PostgresJsDatabase, authUserId: string): Promise<Actor> {
  const [admin] = await db
    .select({ email: superAdmins.email })
    .from(superAdmins)
    .where(eq(superAdmins.authUserId, authUserId));
  if (admin) return { kind: "super_admin", authUserId, email: admin.email };

  const [row] = await db
    .select({
      accountId: accounts.id,
      accountStatus: accounts.status,
      mustChangePassword: accounts.mustChangePassword,
      tempPasswordExpiresAt: accounts.tempPasswordExpiresAt,
      orgStatus: organizations.status,
      org: {
        id: organizations.id,
        name: organizations.name,
        domain: organizations.domain,
        schemaName: organizations.schemaName,
      },
    })
    .from(accounts)
    .innerJoin(organizations, eq(organizations.id, accounts.orgId))
    .where(eq(accounts.authUserId, authUserId));

  if (!row) return { kind: "blocked", reason: "no_account" };
  if (row.accountStatus !== "active") return { kind: "blocked", reason: "account_deactivated" };
  if (row.orgStatus !== "active") return { kind: "blocked", reason: "org_suspended" };
  if (row.mustChangePassword) {
    const expiresAt = row.tempPasswordExpiresAt;
    if (!expiresAt || expiresAt <= new Date()) return { kind: "blocked", reason: "password_expired" };
    return { kind: "password_change", authUserId, tempPasswordIssuedAt: issuedAt(expiresAt) };
  }
  return {
    kind: "org",
    authUserId,
    accountId: row.accountId,
    org: row.org,
  };
}
