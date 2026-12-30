import { eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, test } from "vitest";

import { employees, leaveRequests, leaveTypes } from "@/db/org/schema";
import * as leave from "@/server/org/leave";
import { saveHoliday, saveWeekend } from "@/server/org/settings";
import { createOrgFixture } from "./org-fixture";

let f: Awaited<ReturnType<typeof createOrgFixture>>;
const p: Record<string, string> = {};
const types: Record<string, string> = {};

beforeAll(async () => {
  f = await createOrgFixture();
  p.admin = await f.addPerson("admin", "Org Admin");
  p.hr = await f.addPerson("hr", "HR");
  for (const name of ["head", "lead", "dev", "other", "loner"]) p[name] = await f.addPerson(name, "Employee");
  await f.addGroup("Team", p.lead, [p.dev]);
  await f.addGroup("Leads", p.head, [p.lead, p.other]);
  await f.as(p.admin, async (ctx) => {
    const add = (name: string, isPaid: boolean, yearlyAllowance: string, approvalLevels: number) =>
      leave.addLeaveType(ctx, { name, isPaid, yearlyAllowance, approvalLevels });
    await add("Annual", true, "3", 1);
    await add("Long", true, "10", 2);
    await add("Unpaid", false, "0", 1);
    await saveHoliday(ctx, { date: "2026-01-26", name: "Republic Day" });
    for (const t of await leave.listLeaveTypes(ctx.tx)) types[t.name] = t.id;
  });
});
afterAll(() => f?.drop());

const apply = (who: string, type: string, startDate: string, endDate = startDate, halfDay = false) =>
  f.as(p[who], (ctx) =>
    leave.applyForLeave(ctx, { leaveTypeId: types[type], startDate, endDate, halfDay, reason: "Trip" }),
  );
const decide = (who: string, id: string, level = 1, decision: "approved" | "rejected" = "approved") =>
  f.as(p[who], (ctx) => leave.decideLeave(ctx, id, level, { decision, comment: "Because" }));
const inbox = async (who: string) => (await f.as(p[who], leave.listToDecide)).map((r) => r.id);
const get = (id: string) =>
  f.as(p.admin, async ({ tx }) => (await tx.select().from(leaveRequests).where(eq(leaveRequests.id, id)))[0]);
const balance = async (who: string, type: string, year = 2026) =>
  (await f.as(p[who], ({ tx }) => leave.listBalances(tx, p[who], year))).find((b) => b.type === type)!;

describe("applying", () => {
  test("skips weekends and holidays, and counts half days as 0.5", async () => {
    // Friday to Tuesday, over a weekend and the holiday on Monday.
    expect((await get(await apply("other", "Long", "2026-01-23", "2026-01-27"))).days).toBe("2.0");
    expect((await get(await apply("other", "Long", "2026-01-28", "2026-01-28", true))).days).toBe("0.5");
    await expect(apply("other", "Long", "2026-01-24", "2026-01-26")).rejects.toThrow("all weekends or holidays");
  });

  test("refuses overlaps, but allows two halves of one day", async () => {
    await expect(apply("other", "Annual", "2026-01-27", "2026-01-30")).rejects.toThrow("already have leave on 2026-01-27");
    await expect(apply("other", "Annual", "2026-01-28")).rejects.toThrow("already have leave");
    await apply("other", "Annual", "2026-01-28", "2026-01-28", true);
    await expect(apply("other", "Annual", "2026-01-28", "2026-01-28", true)).rejects.toThrow("already have leave");
  });

  test("two overlapping requests sent at once: only one is saved", async () => {
    const send = (db: typeof f.db) =>
      f.as(
        p.loner,
        (ctx) =>
          leave.applyForLeave(ctx, {
            leaveTypeId: types.Annual,
            startDate: "2026-03-02",
            endDate: "2026-03-02",
            halfDay: false,
            reason: "Trip",
          }),
        db,
      );
    const results = await Promise.allSettled([send(f.db), send(f.otherDb)]);
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
  });

  test("refuses dates before joining, more than a year ahead, and switched-off types", async () => {
    await expect(apply("dev", "Annual", "2025-12-30")).rejects.toThrow("before your joining date");
    await expect(apply("dev", "Annual", "2099-01-01")).rejects.toThrow("one year ahead");
    await f.as(p.admin, async ({ tx }) => tx.update(leaveTypes).set({ isActive: false }).where(eq(leaveTypes.name, "Unpaid")));
    await expect(apply("dev", "Unpaid", "2026-02-02")).rejects.toThrow("active leave type");
    await f.as(p.admin, async ({ tx }) => tx.update(leaveTypes).set({ isActive: true }).where(eq(leaveTypes.name, "Unpaid")));
  });
});

describe("approving", () => {
  test("two levels need both approvals, in order", async () => {
    const id = await apply("dev", "Long", "2026-04-01", "2026-04-02");
    expect(await inbox("lead")).toContain(id);
    expect(await inbox("head")).not.toContain(id);
    await expect(decide("head", id)).rejects.toThrow("not waiting for you");

    await decide("lead", id);
    expect((await get(id)).status).toBe("pending");
    expect(await inbox("lead")).not.toContain(id);
    await expect(decide("lead", id, 2)).rejects.toThrow("not waiting for you");
    await expect(decide("head", id, 1)).rejects.toThrow("already decided");

    expect(await inbox("head")).toContain(id);
    await decide("head", id, 2);
    expect((await get(id)).status).toBe("approved");
    await expect(decide("head", id, 3)).rejects.toThrow("already decided");
  });

  test("a rejection at the first level ends it", async () => {
    const id = await apply("dev", "Long", "2026-04-06");
    await decide("lead", id, 1, "rejected");
    expect((await get(id)).status).toBe("rejected");
    expect(await inbox("head")).not.toContain(id);
  });

  test("a manager sees only their own group", async () => {
    const id = await apply("loner", "Annual", "2026-04-07");
    for (const who of ["lead", "head"]) expect(await inbox(who)).not.toContain(id);
    await expect(decide("lead", id)).rejects.toThrow("not waiting for you");
    expect(await inbox("hr")).toContain(id);
    await decide("hr", id);
    expect((await get(id)).status).toBe("approved");
  });

  test("nobody can approve their own leave, even with permission to decide any", async () => {
    const id = await apply("hr", "Annual", "2026-04-08");
    expect(await inbox("hr")).not.toContain(id);
    await expect(decide("hr", id)).rejects.toThrow("not waiting for you");
    await decide("admin", id);
  });

  test("a deactivated manager's requests move up", async () => {
    const id = await apply("dev", "Annual", "2026-04-09");
    const setLead = (status: "active" | "deactivated") =>
      f.as(p.admin, async ({ tx }) => tx.update(employees).set({ status }).where(eq(employees.id, p.lead)));
    await setLead("deactivated");
    expect(await inbox("head")).toContain(id);
    await setLead("active");
    await decide("lead", id);
  });
});

describe("balances and cancelling", () => {
  test("change on approval and return on cancellation", async () => {
    const future = new Date(Date.now() + 30 * 86_400_000);
    while (future.getUTCDay() % 6 === 0) future.setUTCDate(future.getUTCDate() + 1);
    const date = future.toISOString().slice(0, 10);
    const now = () => balance("lead", "Long", future.getUTCFullYear());
    expect(await now()).toMatchObject({ approved: 0, pending: 0, allowance: 10 });
    const id = await apply("lead", "Long", date);
    expect(await now()).toMatchObject({ approved: 0, pending: 1 });
    await decide("head", id);
    await decide("hr", id, 2);
    expect(await now()).toMatchObject({ approved: 1, pending: 0 });

    await expect(f.as(p.dev, (ctx) => leave.cancelLeave(ctx, id))).rejects.toThrow("no longer exists");
    await f.as(p.lead, (ctx) => leave.cancelLeave(ctx, id));
    expect(await now()).toMatchObject({ approved: 0, pending: 0 });
    await apply("lead", "Long", date);
  });

  test("approved leave cannot be cancelled once it has started", async () => {
    const id = await apply("dev", "Annual", "2026-04-13");
    await decide("lead", id);
    await expect(f.as(p.dev, (ctx) => leave.cancelLeave(ctx, id))).rejects.toThrow("no longer be cancelled");
  });

  test("a new allowance does not change the year of someone who already applied", async () => {
    await f.as(p.admin, (ctx) =>
      leave.editLeaveType(ctx, types.Annual, { name: "Annual", yearlyAllowance: "20", approvalLevels: 1, isActive: true }),
    );
    expect((await balance("dev", "Annual")).allowance).toBe(3);
    expect((await balance("head", "Annual")).allowance).toBe(20);
  });
});

test("payroll sees rejected, pending, over-allowance and unpaid leave", async () => {
  // dev has 2 approved Annual days in April and an allowance of 3.
  const approved = await apply("dev", "Annual", "2026-05-04", "2026-05-05");
  await decide("lead", approved);
  const unpaid = await apply("dev", "Unpaid", "2026-05-06");
  await decide("lead", unpaid);
  const rejected = await apply("dev", "Annual", "2026-05-07");
  await decide("lead", rejected, 1, "rejected");
  await apply("dev", "Annual", "2026-05-08");
  const cancelled = await apply("dev", "Annual", "2026-05-11");
  await f.as(p.dev, (ctx) => leave.cancelLeave(ctx, cancelled));

  const may = await f.as(p.admin, ({ tx }) => leave.leaveDeductions(tx, "2026-05-01", "2026-05-31"));
  expect(may.map((d) => [d.employeeId === p.dev, d.date, d.portion, d.reason])).toEqual([
    [true, "2026-05-05", 1, "over_allowance"],
    [true, "2026-05-06", 1, "unpaid_type"],
    [true, "2026-05-07", 1, "rejected"],
    [true, "2026-05-08", 1, "pending"],
  ]);

  const all = await f.as(p.admin, ({ tx }) => leave.listAllLeave(tx, 2026));
  const row = (id: string) => all.find((r) => r.id === id);
  expect(row(approved)).toMatchObject({ deducted: 1, flagged: true });
  expect(row(unpaid)).toMatchObject({ deducted: 1, flagged: false });
  expect(row(cancelled)).toMatchObject({ deducted: 0, flagged: false });
});

test("the org can choose its own weekend", async () => {
  await f.as(p.admin, (ctx) => saveWeekend(ctx, [5]));
  expect((await get(await apply("other", "Long", "2026-06-05", "2026-06-07"))).days).toBe("2.0");
});
