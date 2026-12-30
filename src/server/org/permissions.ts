import { eq } from "drizzle-orm";

import { employeeRoles, employees, rolePermissions } from "@/db/org/schema";
import { type Permission, isPermission } from "@/lib/permissions";
import type { OrgDb } from "@/server/db/run-in-org";

export class PermissionError extends Error {
  constructor(permission: Permission) {
    super(`Missing permission: ${permission}`);
    this.name = "PermissionError";
  }
}

export type OrgMember = {
  employeeId: string;
  fullName: string;
  permissions: ReadonlySet<Permission>;
};

/** Loads the employee behind an account, or null if there is no active one. */
export async function loadMember(tx: OrgDb, accountId: string): Promise<OrgMember | null> {
  const [employee] = await tx
    .select({ id: employees.id, fullName: employees.fullName, status: employees.status })
    .from(employees)
    .where(eq(employees.accountId, accountId));
  if (!employee || employee.status !== "active") return null;

  const rows = await tx
    .selectDistinct({ permission: rolePermissions.permission })
    .from(employeeRoles)
    .innerJoin(rolePermissions, eq(rolePermissions.roleId, employeeRoles.roleId))
    .where(eq(employeeRoles.employeeId, employee.id));

  return {
    employeeId: employee.id,
    fullName: employee.fullName,
    permissions: new Set(rows.map((r) => r.permission).filter(isPermission)),
  };
}

export function assertPermission(member: OrgMember, permission: Permission) {
  if (!member.permissions.has(permission)) throw new PermissionError(permission);
}
