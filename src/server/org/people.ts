import { randomUUID } from "node:crypto";

import { and, asc, eq, inArray, ne } from "drizzle-orm";
import { z } from "zod";

import {
  departments,
  designations,
  employeeRoles,
  employees,
  groupMembers,
  groups,
  roles,
} from "@/db/org/schema";
import { accounts } from "@/db/platform/schema";
import { EmailInUseError, type LoginAdmin } from "@/server/auth/login-admin";
import { newTempPassword, tempPasswordExpiry } from "@/server/auth/temp-password";
import { type OrgDb, asPlatform } from "@/server/db/run-in-org";
import type { OneTimeLogin } from "@/server/provisioning/onboard-org";
import { audit } from "./audit";
import { type OrgContext, UserError } from "./context";
import { assertHoldsAll, lockStructure, permissionsOf, rolesPermissions } from "./permissions";
import { assertAdminRemains } from "./roles";
import { addSalary, salarySchema } from "./salaries";
import { nameSchema, setGroup } from "./structure";

export const profileSchema = z.object({
  fullName: nameSchema,
  departmentId: z.uuid({ error: "Choose a department." }),
  designationId: z.uuid({ error: "Choose a designation." }),
  groupId: z.uuid().nullable(),
  joinedOn: z.iso.date({ error: "Enter the joining date." }),
});

export const newUserSchema = profileSchema.extend({
  email: z.string().trim().toLowerCase().pipe(z.email({ error: "Enter a valid email." })),
  roleIds: z.array(z.uuid()).min(1, { error: "Choose at least one role." }),
  salary: salarySchema,
});

const person = {
  id: employees.id,
  fullName: employees.fullName,
  email: employees.email,
  status: employees.status,
  joinedOn: employees.joinedOn,
  departmentId: employees.departmentId,
  department: departments.name,
  designationId: employees.designationId,
  designation: designations.name,
  groupId: groups.id,
  group: groups.name,
};

function people(tx: OrgDb) {
  return tx
    .select(person)
    .from(employees)
    .leftJoin(departments, eq(departments.id, employees.departmentId))
    .leftJoin(designations, eq(designations.id, employees.designationId))
    .leftJoin(groupMembers, eq(groupMembers.employeeId, employees.id))
    .leftJoin(groups, eq(groups.id, groupMembers.groupId));
}

/** Never includes salaries. Those need `salary.view` and come from salaries.ts. */
export function listPeople(tx: OrgDb) {
  return people(tx).orderBy(asc(employees.status), asc(employees.fullName));
}

export async function getPerson(tx: OrgDb, id: string) {
  const [row] = await people(tx).where(eq(employees.id, id));
  if (!row) return null;
  const held = await tx
    .select({ id: roles.id, name: roles.name })
    .from(employeeRoles)
    .innerJoin(roles, eq(roles.id, employeeRoles.roleId))
    .where(eq(employeeRoles.employeeId, id))
    .orderBy(asc(roles.name));
  return { ...row, roles: held };
}

async function assertActivePlace(tx: OrgDb, input: { departmentId: string; designationId: string }) {
  const [department] = await tx
    .select({ id: departments.id })
    .from(departments)
    .where(and(eq(departments.id, input.departmentId), eq(departments.isActive, true)));
  const [designation] = await tx
    .select({ id: designations.id })
    .from(designations)
    .where(and(eq(designations.id, input.designationId), eq(designations.isActive, true)));
  if (!department || !designation) {
    throw new UserError("Choose an active department and designation.");
  }
}

/** Needs users.create, roles.assign and salary.edit, because it sets all three. */
export async function createUser(
  ctx: OrgContext,
  logins: LoginAdmin,
  input: z.infer<typeof newUserSchema>,
): Promise<OneTimeLogin> {
  const { tx, member, org } = ctx;
  if (!input.email.endsWith(`@${org.domain}`)) {
    throw new UserError(`The email must end with @${org.domain}.`);
  }
  assertHoldsAll(member, await rolesPermissions(tx, input.roleIds));
  await assertActivePlace(tx, input);

  const authUserId = randomUUID();
  const account = await asPlatform(tx, org.schemaName, async () => {
    const [created] = await tx
      .insert(accounts)
      .values({
        authUserId,
        orgId: org.id,
        email: input.email,
        mustChangePassword: true,
        tempPasswordExpiresAt: tempPasswordExpiry(),
      })
      .onConflictDoNothing({ target: accounts.email })
      .returning({ id: accounts.id });
    if (!created) throw new UserError("Someone already uses this email.");
    return created;
  });

  const [employee] = await tx
    .insert(employees)
    .values({
      accountId: account.id,
      fullName: input.fullName,
      email: input.email,
      departmentId: input.departmentId,
      designationId: input.designationId,
      joinedOn: input.joinedOn,
    })
    .returning({ id: employees.id });
  await tx
    .insert(employeeRoles)
    .values([...new Set(input.roleIds)].map((roleId) => ({ employeeId: employee.id, roleId })));
  if (input.groupId) await setGroup(ctx, employee.id, input.groupId);
  await audit(ctx, "user.created", employee.id, { email: input.email });
  await addSalary(ctx, employee.id, input.joinedOn, input.salary);

  // Last, so a failure here undoes everything above.
  const password = newTempPassword();
  try {
    await logins.create({ id: authUserId, email: input.email, password });
  } catch (error) {
    if (error instanceof EmailInUseError) throw new UserError("Someone already uses this email.");
    throw error;
  }
  return { email: input.email, password };
}

/** Refuses changes to someone who can do more than you can. */
async function loadTarget(ctx: OrgContext, id: string) {
  const [target] = await ctx.tx.select().from(employees).where(eq(employees.id, id));
  if (!target) throw new UserError("This user no longer exists.");
  if (id !== ctx.member.employeeId) assertHoldsAll(ctx.member, await permissionsOf(ctx.tx, id));
  return target;
}

export async function editUser(
  ctx: OrgContext,
  id: string,
  input: z.infer<typeof profileSchema>,
) {
  const target = await loadTarget(ctx, id);
  const moved =
    target.departmentId !== input.departmentId || target.designationId !== input.designationId;
  if (moved) await assertActivePlace(ctx.tx, input);
  const { groupId, ...fields } = input;
  await ctx.tx.update(employees).set(fields).where(eq(employees.id, id));
  await setGroup(ctx, id, groupId);
  await audit(ctx, "user.edited", id);
}

export async function setRoles(ctx: OrgContext, id: string, roleIds: string[]) {
  const { tx, member } = ctx;
  await lockStructure(tx);
  await loadTarget(ctx, id);
  const current = await tx
    .select({ id: roles.id, name: roles.name })
    .from(employeeRoles)
    .innerJoin(roles, eq(roles.id, employeeRoles.roleId))
    .where(eq(employeeRoles.employeeId, id));
  const wanted = roleIds.length
    ? await tx
        .select({ id: roles.id, name: roles.name })
        .from(roles)
        .where(inArray(roles.id, roleIds))
    : [];
  if (!wanted.length) throw new UserError("Choose at least one role.");

  const added = wanted.filter((w) => !current.some((c) => c.id === w.id));
  const removed = current.filter((c) => !wanted.some((w) => w.id === c.id));
  if (!added.length && !removed.length) return;
  assertHoldsAll(member, await rolesPermissions(tx, [...added, ...removed].map((r) => r.id)));

  await tx.delete(employeeRoles).where(eq(employeeRoles.employeeId, id));
  await tx.insert(employeeRoles).values(wanted.map((r) => ({ employeeId: id, roleId: r.id })));
  await assertAdminRemains(tx);
  await audit(ctx, "user.roles_changed", id, {
    added: added.map((r) => r.name),
    removed: removed.map((r) => r.name),
  });
}

export async function setUserStatus(
  ctx: OrgContext,
  id: string,
  status: "active" | "deactivated",
) {
  const { tx, member, org } = ctx;
  if (id === member.employeeId) throw new UserError("You cannot deactivate yourself.");
  await lockStructure(tx);
  const target = await loadTarget(ctx, id);
  if (target.status === status) return;
  await tx.update(employees).set({ status }).where(eq(employees.id, id));
  await assertAdminRemains(tx);
  await audit(ctx, status === "active" ? "user.reactivated" : "user.deactivated", id);
  await asPlatform(tx, org.schemaName, () =>
    tx
      .update(accounts)
      .set({ status })
      .where(and(eq(accounts.id, target.accountId), eq(accounts.orgId, org.id))),
  );
}

export async function resetUserPassword(
  ctx: OrgContext,
  logins: LoginAdmin,
  id: string,
): Promise<OneTimeLogin> {
  const { tx, org } = ctx;
  if (id === ctx.member.employeeId) throw new UserError("Ask another admin to reset yours.");
  const target = await loadTarget(ctx, id);
  if (target.status !== "active") throw new UserError("Reactivate this user first.");
  await audit(ctx, "user.password_reset", id);
  const [account] = await asPlatform(tx, org.schemaName, () =>
    tx
      .update(accounts)
      .set({ mustChangePassword: true, tempPasswordExpiresAt: tempPasswordExpiry() })
      .where(and(eq(accounts.id, target.accountId), eq(accounts.orgId, org.id)))
      .returning({ authUserId: accounts.authUserId, email: accounts.email }),
  );
  const password = newTempPassword();
  await logins.setPassword(account.authUserId, password);
  return { email: account.email, password };
}

/** Active people who could manage a group. */
export function listManagers(tx: OrgDb) {
  return tx
    .select({ id: employees.id, name: employees.fullName })
    .from(employees)
    .where(ne(employees.status, "deactivated"))
    .orderBy(asc(employees.fullName));
}
