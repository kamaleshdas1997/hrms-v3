import { asc, count, eq } from "drizzle-orm";
import { z } from "zod";

import {
  departments,
  designations,
  employees,
  groupMembers,
  groups,
  salaryComponents,
} from "@/db/org/schema";
import type { OrgDb } from "@/server/db/run-in-org";
import { type OrgContext, UserError } from "./context";
import { findLoop } from "./hierarchy";
import { lockStructure } from "./permissions";

export const nameSchema = z.string().trim().min(2, { error: "Enter a name." }).max(80);

export const amountSchema = z
  .string()
  .trim()
  .regex(/^\d{1,12}(\.\d{1,2})?$/, { error: "Enter an amount such as 1500 or 1500.50." });

/* Departments and designations work the same way. */

const lists = { departments, designations };
export type ListName = keyof typeof lists;

export function listNames(tx: OrgDb, list: ListName) {
  const table = lists[list];
  return tx.select().from(table).orderBy(asc(table.name));
}

export async function addName({ tx }: OrgContext, list: ListName, name: string) {
  await tx.insert(lists[list]).values({ name: nameSchema.parse(name) });
}

export async function editName(
  { tx }: OrgContext,
  list: ListName,
  id: string,
  change: { name?: string; isActive?: boolean },
) {
  const table = lists[list];
  await tx.update(table).set(change).where(eq(table.id, id));
}

/* Groups */

export const groupSchema = z.object({
  name: nameSchema,
  kind: z.enum(["employee", "manager"]),
  managerId: z.uuid({ error: "Choose a manager." }),
  isActive: z.boolean().default(true),
});

export function listGroups(tx: OrgDb) {
  return tx
    .select({
      id: groups.id,
      name: groups.name,
      kind: groups.kind,
      managerId: groups.managerId,
      managerName: employees.fullName,
      isActive: groups.isActive,
      members: count(groupMembers.employeeId),
    })
    .from(groups)
    .innerJoin(employees, eq(employees.id, groups.managerId))
    .leftJoin(groupMembers, eq(groupMembers.groupId, groups.id))
    .groupBy(groups.id, employees.fullName)
    .orderBy(asc(groups.name));
}

export async function assertNoLoop(tx: OrgDb) {
  const rows = await tx
    .select({ id: groupMembers.employeeId, managerId: groups.managerId })
    .from(groupMembers)
    .innerJoin(groups, eq(groups.id, groupMembers.groupId));
  const loop = findLoop(new Map(rows.map((r) => [r.id, r.managerId])));
  if (!loop) return;
  throw new UserError(
    loop.length === 1
      ? "A person cannot be a member of the group they manage."
      : "This would make people each other's manager. Choose a different manager or group.",
  );
}

async function assertActiveEmployee(tx: OrgDb, id: string) {
  const [row] = await tx
    .select({ status: employees.status })
    .from(employees)
    .where(eq(employees.id, id));
  if (row?.status !== "active") throw new UserError("Choose an active user as the manager.");
}

export async function saveGroup(
  { tx }: OrgContext,
  id: string | null,
  input: z.infer<typeof groupSchema>,
) {
  await lockStructure(tx);
  await assertActiveEmployee(tx, input.managerId);
  if (!id) {
    await tx.insert(groups).values(input);
    return;
  }
  if (!input.isActive) {
    const [{ members }] = await tx
      .select({ members: count() })
      .from(groupMembers)
      .where(eq(groupMembers.groupId, id));
    if (members) throw new UserError("Move this group's members to another group first.");
  }
  await tx.update(groups).set(input).where(eq(groups.id, id));
  await assertNoLoop(tx);
}

/** Puts someone in one group, replacing any earlier one. Null removes them from groups. */
export async function setGroup({ tx }: OrgContext, employeeId: string, groupId: string | null) {
  await lockStructure(tx);
  if (!groupId) {
    await tx.delete(groupMembers).where(eq(groupMembers.employeeId, employeeId));
    return;
  }
  const [group] = await tx
    .select({ isActive: groups.isActive })
    .from(groups)
    .where(eq(groups.id, groupId));
  if (!group?.isActive) throw new UserError("Choose an active group.");
  await tx
    .insert(groupMembers)
    .values({ employeeId, groupId })
    .onConflictDoUpdate({ target: groupMembers.employeeId, set: { groupId } });
  await assertNoLoop(tx);
}

/* Salary components */

export const componentSchema = z
  .object({
    name: nameSchema,
    type: z.enum(["addition", "deduction"]),
    calculation: z.enum(["fixed", "percentage"]),
    defaultValue: amountSchema,
  })
  .refine((c) => c.calculation === "fixed" || Number(c.defaultValue) <= 100, {
    error: "A percentage cannot be more than 100.",
  });

export function listComponents(tx: OrgDb) {
  return tx
    .select()
    .from(salaryComponents)
    .orderBy(asc(salaryComponents.type), asc(salaryComponents.name));
}

export async function addComponent({ tx }: OrgContext, input: z.infer<typeof componentSchema>) {
  await tx.insert(salaryComponents).values(input);
}

/** Type and calculation cannot change, so past salaries keep their meaning. */
export async function editComponent(
  { tx }: OrgContext,
  id: string,
  change: { name: string; defaultValue: string; isActive: boolean },
) {
  const [current] = await tx.select().from(salaryComponents).where(eq(salaryComponents.id, id));
  if (!current) throw new UserError("This component no longer exists.");
  if (current.calculation === "percentage" && Number(change.defaultValue) > 100) {
    throw new UserError("A percentage cannot be more than 100.");
  }
  await tx.update(salaryComponents).set(change).where(eq(salaryComponents.id, id));
}
