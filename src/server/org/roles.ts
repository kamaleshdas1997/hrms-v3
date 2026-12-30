import { and, asc, count, eq } from "drizzle-orm";
import { z } from "zod";

import { employeeRoles, employees, rolePermissions, roles } from "@/db/org/schema";
import { type Permission, isPermission } from "@/lib/permissions";
import type { OrgDb } from "@/server/db/run-in-org";
import { audit } from "./audit";
import { type OrgContext, UserError } from "./context";
import { assertHoldsAll, lockStructure } from "./permissions";
import { nameSchema } from "./structure";

export const roleSchema = z.object({
  name: nameSchema,
  description: z.string().trim().max(200),
  permissions: z.array(z.custom<Permission>((v) => typeof v === "string" && isPermission(v))),
});

export function listRoles(tx: OrgDb) {
  return tx
    .select({
      id: roles.id,
      name: roles.name,
      description: roles.description,
      isLocked: roles.isLocked,
      users: count(employees.id),
    })
    .from(roles)
    .leftJoin(employeeRoles, eq(employeeRoles.roleId, roles.id))
    .leftJoin(
      employees,
      and(eq(employees.id, employeeRoles.employeeId), eq(employees.status, "active")),
    )
    .groupBy(roles.id)
    .orderBy(asc(roles.name));
}

export async function getRole(tx: OrgDb, id: string) {
  const [role] = await tx.select().from(roles).where(eq(roles.id, id));
  if (!role) return null;
  const rows = await tx
    .select({ permission: rolePermissions.permission })
    .from(rolePermissions)
    .where(eq(rolePermissions.roleId, id));
  return { ...role, permissions: rows.map((r) => r.permission).filter(isPermission) };
}

/** Creates a role, or edits one when `id` is given. */
export async function saveRole(
  ctx: OrgContext,
  id: string | null,
  input: z.infer<typeof roleSchema>,
) {
  const { tx, member } = ctx;
  await lockStructure(tx);
  const before = id ? await getRole(tx, id) : null;
  if (id && !before) throw new UserError("This role no longer exists.");
  if (before?.isLocked) throw new UserError("This role is locked and cannot be changed.");

  const had = new Set(before?.permissions);
  const wants = new Set(input.permissions);
  const added = [...wants].filter((p) => !had.has(p));
  const removed = [...had].filter((p) => !wants.has(p));
  assertHoldsAll(member, [...added, ...removed]);

  const fields = { name: input.name, description: input.description };
  const [{ id: roleId }] = before
    ? await tx.update(roles).set(fields).where(eq(roles.id, before.id)).returning({ id: roles.id })
    : await tx.insert(roles).values(fields).returning({ id: roles.id });

  await tx.delete(rolePermissions).where(eq(rolePermissions.roleId, roleId));
  if (wants.size) {
    await tx
      .insert(rolePermissions)
      .values([...wants].map((permission) => ({ roleId, permission })));
  }
  await audit(ctx, before ? "role.edited" : "role.created", roleId, {
    name: input.name,
    added,
    removed,
  });
  return roleId;
}

/** Call after any change that could remove an admin. A throw undoes the change. */
export async function assertAdminRemains(tx: OrgDb) {
  const [{ admins }] = await tx
    .select({ admins: count() })
    .from(employeeRoles)
    .innerJoin(roles, and(eq(roles.id, employeeRoles.roleId), eq(roles.isLocked, true)))
    .innerJoin(
      employees,
      and(eq(employees.id, employeeRoles.employeeId), eq(employees.status, "active")),
    );
  if (!admins) throw new UserError("The organisation must keep at least one active Org Admin.");
}
