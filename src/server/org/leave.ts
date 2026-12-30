import { and, asc, desc, eq, gte, inArray, lte, ne, sql } from "drizzle-orm";
import { z } from "zod";

import {
  employees,
  groupMembers,
  groups,
  leaveApprovals,
  leaveBalances,
  leaveDays,
  leaveRequests,
  leaveTypes,
} from "@/db/org/schema";
import {
  type TakenDay,
  approverChain,
  findDeductions,
  isFlagged,
  mayDecide,
  workingDays,
} from "@/lib/leave";
import type { OrgDb } from "@/server/db/run-in-org";
import { type OrgContext, UserError } from "./context";
import { getSettings, listHolidays } from "./settings";
import { nameSchema } from "./structure";

const today = () => new Date().toISOString().slice(0, 10);

/* Leave types */

const allowanceSchema = z
  .string()
  .trim()
  .regex(/^\d{1,3}(\.[05])?$/, { error: "Enter the days per year, in whole or half days." })
  .refine((v) => Number(v) <= 366, { error: "A year has at most 366 days." });

export const leaveTypeEditSchema = z.object({
  name: nameSchema,
  yearlyAllowance: allowanceSchema,
  approvalLevels: z.coerce.number().int().min(1).max(5),
  isActive: z.boolean(),
});
export const leaveTypeSchema = leaveTypeEditSchema
  .omit({ isActive: true })
  .extend({ isPaid: z.boolean() });

export function listLeaveTypes(tx: OrgDb) {
  return tx.select().from(leaveTypes).orderBy(asc(leaveTypes.name));
}

export async function addLeaveType({ tx }: OrgContext, input: z.infer<typeof leaveTypeSchema>) {
  await tx.insert(leaveTypes).values(input);
}

export async function editLeaveType(
  { tx }: OrgContext,
  id: string,
  input: z.infer<typeof leaveTypeEditSchema>,
) {
  await tx.update(leaveTypes).set(input).where(eq(leaveTypes.id, id));
}

/* Applying */

export const applySchema = z
  .object({
    leaveTypeId: z.uuid({ error: "Choose a leave type." }),
    startDate: z.iso.date({ error: "Enter the first day." }),
    endDate: z.iso.date({ error: "Enter the last day." }),
    halfDay: z.boolean(),
    reason: z.string().trim().min(3, { error: "Enter a reason." }).max(500),
  })
  .refine((v) => v.endDate >= v.startDate, { error: "The last day is before the first day." })
  .refine((v) => !v.halfDay || v.startDate === v.endDate, {
    error: "A half day must start and end on the same date.",
  });

export async function applyForLeave(
  { tx, member }: OrgContext,
  input: z.infer<typeof applySchema>,
) {
  // The lock makes two requests sent at once see each other.
  const [me] = await tx
    .select({ joinedOn: employees.joinedOn })
    .from(employees)
    .where(eq(employees.id, member.employeeId))
    .for("update");
  if (me.joinedOn && input.startDate < me.joinedOn) {
    throw new UserError("Leave cannot start before your joining date.");
  }
  const limit = new Date();
  limit.setUTCFullYear(limit.getUTCFullYear() + 1);
  if (input.endDate > limit.toISOString().slice(0, 10)) {
    throw new UserError("Leave can be booked up to one year ahead.");
  }
  const [type] = await tx.select().from(leaveTypes).where(eq(leaveTypes.id, input.leaveTypeId));
  if (!type?.isActive) throw new UserError("Choose an active leave type.");

  const { weekendDays } = await getSettings(tx);
  const days = workingDays({
    start: input.startDate,
    end: input.endDate,
    halfDay: input.halfDay,
    weekendDays,
    holidays: new Set((await listHolidays(tx)).map((h) => h.date)),
  });
  if (!days.length) throw new UserError("These dates are all weekends or holidays.");

  const booked = await tx
    .select({ date: leaveDays.date, total: sql<string>`sum(${leaveDays.portion})` })
    .from(leaveDays)
    .innerJoin(leaveRequests, eq(leaveRequests.id, leaveDays.requestId))
    .where(
      and(
        eq(leaveRequests.employeeId, member.employeeId),
        inArray(leaveRequests.status, ["pending", "approved"]),
        gte(leaveDays.date, input.startDate),
        lte(leaveDays.date, input.endDate),
      ),
    )
    .groupBy(leaveDays.date);
  for (const day of days) {
    const taken = Number(booked.find((b) => b.date === day.date)?.total ?? 0);
    if (taken + day.portion > 1) throw new UserError(`You already have leave on ${day.date}.`);
  }

  const [request] = await tx
    .insert(leaveRequests)
    .values({
      employeeId: member.employeeId,
      leaveTypeId: type.id,
      startDate: input.startDate,
      endDate: input.endDate,
      days: String(days.reduce((sum, d) => sum + d.portion, 0)),
      reason: input.reason,
      levels: type.approvalLevels,
    })
    .returning({ id: leaveRequests.id });
  await tx
    .insert(leaveDays)
    .values(days.map((d) => ({ requestId: request.id, date: d.date, portion: String(d.portion) })));
  await tx
    .insert(leaveBalances)
    .values(
      [...new Set(days.map((d) => Number(d.date.slice(0, 4))))].map((year) => ({
        employeeId: member.employeeId,
        leaveTypeId: type.id,
        year,
        allowance: type.yearlyAllowance,
      })),
    )
    .onConflictDoNothing();
  return request.id;
}

/** Pending leave can always be withdrawn. Approved leave can be, until it starts. */
export async function cancelLeave({ tx, member }: OrgContext, id: string) {
  const [request] = await tx
    .select()
    .from(leaveRequests)
    .where(and(eq(leaveRequests.id, id), eq(leaveRequests.employeeId, member.employeeId)))
    .for("update");
  if (!request) throw new UserError("This request no longer exists.");
  if (!canCancel(request)) throw new UserError("This request can no longer be cancelled.");
  await tx.update(leaveRequests).set({ status: "cancelled" }).where(eq(leaveRequests.id, id));
}

export const canCancel = (r: { status: string; startDate: string }) =>
  r.status === "pending" || (r.status === "approved" && r.startDate > today());

/* Reading */

const requestFields = {
  id: leaveRequests.id,
  employeeId: leaveRequests.employeeId,
  employee: employees.fullName,
  leaveTypeId: leaveRequests.leaveTypeId,
  type: leaveTypes.name,
  isPaid: leaveTypes.isPaid,
  startDate: leaveRequests.startDate,
  endDate: leaveRequests.endDate,
  days: leaveRequests.days,
  reason: leaveRequests.reason,
  status: leaveRequests.status,
  levels: leaveRequests.levels,
};

const requests = (tx: OrgDb) =>
  tx
    .select(requestFields)
    .from(leaveRequests)
    .innerJoin(employees, eq(employees.id, leaveRequests.employeeId))
    .innerJoin(leaveTypes, eq(leaveTypes.id, leaveRequests.leaveTypeId));

async function withHistory<T extends { id: string }>(tx: OrgDb, rows: T[]) {
  const history = rows.length
    ? await tx
        .select({
          requestId: leaveApprovals.requestId,
          level: leaveApprovals.level,
          decidedBy: leaveApprovals.decidedBy,
          by: employees.fullName,
          decision: leaveApprovals.decision,
          comment: leaveApprovals.comment,
        })
        .from(leaveApprovals)
        .innerJoin(employees, eq(employees.id, leaveApprovals.decidedBy))
        .where(inArray(leaveApprovals.requestId, rows.map((r) => r.id)))
        .orderBy(asc(leaveApprovals.level))
    : [];
  return rows.map((r) => ({ ...r, history: history.filter((h) => h.requestId === r.id) }));
}

export async function listMyLeave({ tx, member }: OrgContext) {
  const rows = await requests(tx)
    .where(eq(leaveRequests.employeeId, member.employeeId))
    .orderBy(desc(leaveRequests.startDate));
  return withHistory(tx, rows);
}

/** Every request that touches one year, with the days that would be deducted. */
export async function listAllLeave(tx: OrgDb, year: number) {
  const rows = await requests(tx)
    .where(
      and(
        lte(leaveRequests.startDate, `${year}-12-31`),
        gte(leaveRequests.endDate, `${year}-01-01`),
      ),
    )
    .orderBy(desc(leaveRequests.startDate), asc(employees.fullName));
  const deductions = await leaveDeductions(tx, `${year}-01-01`, `${year}-12-31`);
  return rows.map((r) => {
    const mine = deductions.filter((d) => d.requestId === r.id);
    return {
      ...r,
      deducted: mine.reduce((sum, d) => sum + d.portion, 0),
      flagged: mine.some((d) => isFlagged(d.reason)),
    };
  });
}

export type Balance = {
  leaveTypeId: string;
  type: string;
  isPaid: boolean;
  allowance: number;
  approved: number;
  pending: number;
};

export async function listBalances(
  tx: OrgDb,
  employeeId: string,
  year: number,
): Promise<Balance[]> {
  const rows = await tx
    .select({
      leaveTypeId: leaveTypes.id,
      type: leaveTypes.name,
      isPaid: leaveTypes.isPaid,
      isActive: leaveTypes.isActive,
      allowance: sql<string>`coalesce(${leaveBalances.allowance}, ${leaveTypes.yearlyAllowance})`,
    })
    .from(leaveTypes)
    .leftJoin(
      leaveBalances,
      and(
        eq(leaveBalances.leaveTypeId, leaveTypes.id),
        eq(leaveBalances.employeeId, employeeId),
        eq(leaveBalances.year, year),
      ),
    )
    .orderBy(asc(leaveTypes.name));
  const used = await tx
    .select({
      leaveTypeId: leaveRequests.leaveTypeId,
      status: leaveRequests.status,
      days: sql<string>`sum(${leaveDays.portion})`,
    })
    .from(leaveDays)
    .innerJoin(leaveRequests, eq(leaveRequests.id, leaveDays.requestId))
    .where(
      and(
        eq(leaveRequests.employeeId, employeeId),
        inArray(leaveRequests.status, ["pending", "approved"]),
        gte(leaveDays.date, `${year}-01-01`),
        lte(leaveDays.date, `${year}-12-31`),
      ),
    )
    .groupBy(leaveRequests.leaveTypeId, leaveRequests.status);
  const sum = (id: string, status: string) =>
    Number(used.find((u) => u.leaveTypeId === id && u.status === status)?.days ?? 0);
  return rows
    .map(({ isActive, allowance, ...r }) => ({
      ...r,
      isActive,
      allowance: Number(allowance),
      approved: sum(r.leaveTypeId, "approved"),
      pending: sum(r.leaveTypeId, "pending"),
    }))
    .filter((r) => r.isActive || r.approved || r.pending);
}

/* Approving */

async function loadChart(tx: OrgDb) {
  const people = await tx
    .select({ id: employees.id, status: employees.status, managerId: groups.managerId })
    .from(employees)
    .leftJoin(groupMembers, eq(groupMembers.employeeId, employees.id))
    .leftJoin(groups, eq(groups.id, groupMembers.groupId));
  const managerOf = new Map(people.map((p) => [p.id, p.managerId]));
  const active = new Set(people.filter((p) => p.status === "active").map((p) => p.id));
  return (employeeId: string) => approverChain(employeeId, managerOf, (id) => active.has(id));
}

const mayDecideAs = (member: OrgContext["member"], applicantId: string, chain: string[], approvedBy: string[]) =>
  mayDecide({
    userId: member.employeeId,
    applicantId,
    canDecideAny: member.permissions.has("leave.decide_any"),
    chain,
    approvedBy,
  });

/** Pending requests that are waiting for this user, oldest first. */
export async function listToDecide({ tx, member }: OrgContext) {
  const rows = await withHistory(
    tx,
    await requests(tx)
      .where(and(eq(leaveRequests.status, "pending"), ne(leaveRequests.employeeId, member.employeeId)))
      .orderBy(asc(leaveRequests.createdAt)),
  );
  const chainFor = await loadChart(tx);
  const mine = rows.filter((r) =>
    mayDecideAs(member, r.employeeId, chainFor(r.employeeId), r.history.map((h) => h.decidedBy)),
  );
  return Promise.all(
    mine.map(async (r) => {
      const balances = await listBalances(tx, r.employeeId, Number(r.startDate.slice(0, 4)));
      const balance = balances.find((b) => b.leaveTypeId === r.leaveTypeId);
      return { ...r, left: balance?.isPaid ? balance.allowance - balance.approved : null };
    }),
  );
}

/** True if the Approvals screen has any use for this user. */
export async function isApprover({ tx, member }: OrgContext) {
  if (member.permissions.has("leave.decide_any")) return true;
  const [row] = await tx
    .select({ id: groups.id })
    .from(groups)
    .where(and(eq(groups.managerId, member.employeeId), eq(groups.isActive, true)))
    .limit(1);
  return !!row;
}

export const decisionSchema = z
  .object({
    decision: z.enum(["approved", "rejected"]),
    comment: z.string().trim().max(500),
  })
  .refine((v) => v.decision === "approved" || v.comment.length >= 3, {
    error: "Say why you are rejecting this.",
  });

export async function decideLeave(
  { tx, member }: OrgContext,
  id: string,
  level: number,
  { decision, comment }: z.infer<typeof decisionSchema>,
) {
  const [request] = await tx
    .select()
    .from(leaveRequests)
    .where(eq(leaveRequests.id, id))
    .for("update");
  const earlier = await tx
    .select({ decidedBy: leaveApprovals.decidedBy })
    .from(leaveApprovals)
    .where(eq(leaveApprovals.requestId, id))
    .orderBy(asc(leaveApprovals.level));
  // `level` is what the user saw. If someone decided it meanwhile, do not decide the next one.
  if (request?.status !== "pending" || earlier.length + 1 !== level) {
    throw new UserError("Someone has already decided this. Reload the page.");
  }
  const chain = (await loadChart(tx))(request.employeeId);
  if (!mayDecideAs(member, request.employeeId, chain, earlier.map((e) => e.decidedBy))) {
    throw new UserError("This request is not waiting for you.");
  }

  await tx
    .insert(leaveApprovals)
    .values({ requestId: id, level, decidedBy: member.employeeId, decision, comment });
  if (decision === "rejected" || level >= request.levels) {
    await tx
      .update(leaveRequests)
      .set({ status: decision, decidedAt: new Date() })
      .where(eq(leaveRequests.id, id));
  }
}

/* Payroll */

/** Leave days from `from` to `to` that cost pay, for every employee. Used by payroll. */
export async function leaveDeductions(tx: OrgDb, from: string, to: string) {
  const rows = await tx
    .select({
      employeeId: leaveRequests.employeeId,
      requestId: leaveRequests.id,
      status: leaveRequests.status,
      leaveTypeId: leaveTypes.id,
      isPaid: leaveTypes.isPaid,
      defaultAllowance: leaveTypes.yearlyAllowance,
      allowance: leaveBalances.allowance,
      date: leaveDays.date,
      portion: leaveDays.portion,
    })
    .from(leaveDays)
    .innerJoin(leaveRequests, eq(leaveRequests.id, leaveDays.requestId))
    .innerJoin(leaveTypes, eq(leaveTypes.id, leaveRequests.leaveTypeId))
    .leftJoin(
      leaveBalances,
      and(
        eq(leaveBalances.employeeId, leaveRequests.employeeId),
        eq(leaveBalances.leaveTypeId, leaveTypes.id),
        sql`${leaveBalances.year} = extract(year from ${leaveDays.date})`,
      ),
    )
    .where(
      and(
        ne(leaveRequests.status, "cancelled"),
        gte(leaveDays.date, `${from.slice(0, 4)}-01-01`),
        lte(leaveDays.date, `${to.slice(0, 4)}-12-31`),
      ),
    );

  const allowances = new Map(
    rows.map((r) => [
      `${r.employeeId} ${r.leaveTypeId} ${r.date.slice(0, 4)}`,
      Number(r.allowance ?? r.defaultAllowance),
    ]),
  );
  const byEmployee = Map.groupBy(rows, (r) => r.employeeId);
  return [...byEmployee].flatMap(([employeeId, days]) =>
    findDeductions(
      days.map((d) => ({ ...d, portion: Number(d.portion), status: d.status as TakenDay["status"] })),
      (type, year) => allowances.get(`${employeeId} ${type} ${year}`) ?? 0,
    )
      .filter((d) => d.date >= from && d.date <= to)
      .map((d) => ({ ...d, employeeId })),
  );
}
