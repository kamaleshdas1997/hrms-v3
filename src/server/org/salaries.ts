import { and, asc, desc, eq, inArray } from "drizzle-orm";
import { z } from "zod";

import {
  employeeSalaries,
  employeeSalaryComponents,
  salaryComponents,
} from "@/db/org/schema";
import type { OrgDb } from "@/server/db/run-in-org";
import { audit } from "./audit";
import { type OrgContext, UserError } from "./context";
import { amountSchema } from "./structure";

export const salarySchema = z.object({
  basePay: amountSchema.refine((v) => Number(v) > 0, { error: "Base pay must be more than zero." }),
  components: z.array(z.object({ componentId: z.uuid(), value: amountSchema })),
});

/** All salaries of one employee, newest first. */
export async function listSalaries(tx: OrgDb, employeeId: string) {
  const salaries = await tx
    .select()
    .from(employeeSalaries)
    .where(eq(employeeSalaries.employeeId, employeeId))
    .orderBy(desc(employeeSalaries.effectiveFrom));
  if (!salaries.length) return [];
  const lines = await tx
    .select({
      salaryId: employeeSalaryComponents.salaryId,
      componentId: salaryComponents.id,
      name: salaryComponents.name,
      type: salaryComponents.type,
      calculation: salaryComponents.calculation,
      value: employeeSalaryComponents.value,
    })
    .from(employeeSalaryComponents)
    .innerJoin(salaryComponents, eq(salaryComponents.id, employeeSalaryComponents.componentId))
    .where(inArray(employeeSalaryComponents.salaryId, salaries.map((s) => s.id)))
    .orderBy(asc(salaryComponents.type), asc(salaryComponents.name));
  return salaries.map((s) => ({ ...s, components: lines.filter((l) => l.salaryId === s.id) }));
}

export type Salary = Awaited<ReturnType<typeof listSalaries>>[number];

/** Adds a dated salary. Earlier ones are never touched. */
export async function addSalary(
  ctx: OrgContext,
  employeeId: string,
  effectiveFrom: string,
  input: z.infer<typeof salarySchema>,
) {
  const { tx } = ctx;
  const [latest] = await tx
    .select({ effectiveFrom: employeeSalaries.effectiveFrom })
    .from(employeeSalaries)
    .where(eq(employeeSalaries.employeeId, employeeId))
    .orderBy(desc(employeeSalaries.effectiveFrom))
    .limit(1);
  if (latest && effectiveFrom <= latest.effectiveFrom) {
    throw new UserError(`Choose a start date after ${latest.effectiveFrom}.`);
  }

  const ids = input.components.map((c) => c.componentId);
  const found = ids.length
    ? await tx
        .select()
        .from(salaryComponents)
        .where(and(inArray(salaryComponents.id, ids), eq(salaryComponents.isActive, true)))
    : [];
  if (found.length !== new Set(ids).size || ids.length !== found.length) {
    throw new UserError("One of the salary components is no longer available. Reload the page.");
  }
  for (const { componentId, value } of input.components) {
    const component = found.find((c) => c.id === componentId)!;
    if (component.calculation === "percentage" && Number(value) > 100) {
      throw new UserError(`${component.name} cannot be more than 100%.`);
    }
  }

  const [salary] = await tx
    .insert(employeeSalaries)
    .values({ employeeId, basePay: input.basePay, effectiveFrom })
    .returning({ id: employeeSalaries.id });
  if (input.components.length) {
    await tx
      .insert(employeeSalaryComponents)
      .values(input.components.map((c) => ({ salaryId: salary.id, ...c })));
  }
  await audit(ctx, "salary.changed", employeeId, { effectiveFrom });
}
