import { and, eq, inArray, sql } from "drizzle-orm";

import { employeeRoles, employees, rolePermissions } from "@/db/org/schema";
import { type Permission, isPermission } from "@/lib/permissions";
import type { OrgDb } from "@/server/db/run-in-org";

export class PermissionError extends Error {
  constructor(permission: string) {
    super(`Missing permission: ${permission}`);
    this.name = "PermissionError";
  }
}

export type OrgMember = {
  employeeId: string;
  fullName: string;
  permissions: ReadonlySet<Permission>;
};

/** Everything an employee's roles allow, added together. */
export async function permissionsOf(tx: OrgDb, employeeId: string): Promise<Set<Permission>> {
  const rows = await tx
    .selectDistinct({ permission: rolePermissions.permission })
    .from(employeeRoles)
    .innerJoin(rolePermissions, eq(rolePermissions.roleId, employeeRoles.roleId))
    .where(eq(employeeRoles.employeeId, employeeId));
  return new Set(rows.map((r) => r.permission).filter(isPermission));
}

/** Loads the employee behind an account, or null if there is no active one. */
export async function loadMember(tx: OrgDb, accountId: string): Promise<OrgMember | null> {
  const [employee] = await tx
    .select({ id: employees.id, fullName: employees.fullName })
    .from(employees)
    .where(and(eq(employees.accountId, accountId), eq(employees.status, "active")));
  if (!employee) return null;
  return {
    employeeId: employee.id,
    fullName: employee.fullName,
    permissions: await permissionsOf(tx, employee.id),
  };
}

export function assertPermission(member: OrgMember, ...needed: Permission[]) {
  for (const p of needed) if (!member.permissions.has(p)) throw new PermissionError(p);
}

/**
 * Stops people gaining access through someone else. You cannot hand out, take away, or
 * control an account with, a permission you do not hold yourself.
 */
export function assertHoldsAll(member: OrgMember, permissions: Iterable<string>) {
  for (const p of permissions) {
    if (!isPermission(p) || !member.permissions.has(p)) throw new PermissionError(p);
  }
}

export async function rolesPermissions(tx: OrgDb, roleIds: string[]) {
  if (!roleIds.length) return [];
  const rows = await tx
    .selectDistinct({ permission: rolePermissions.permission })
    .from(rolePermissions)
    .where(inArray(rolePermissions.roleId, roleIds));
  return rows.map((r) => r.permission);
}

/** Makes changes to roles, admins and groups take turns within one org. */
export async function lockStructure(tx: OrgDb) {
  await tx.execute(sql`select pg_advisory_xact_lock(hashtext(current_schema()))`);
}
