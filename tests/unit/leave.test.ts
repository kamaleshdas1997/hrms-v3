import { describe, expect, test } from "vitest";

import { type TakenDay, approverChain, findDeductions, mayDecide, workingDays } from "@/lib/leave";

describe("workingDays", () => {
  const base = { halfDay: false, weekendDays: [0, 6], holidays: new Set<string>() };
  test("leaves out weekends and holidays", () => {
    // Thursday to Tuesday, with Monday a holiday.
    const days = workingDays({ ...base, start: "2026-01-01", end: "2026-01-06", holidays: new Set(["2026-01-05"]) });
    expect(days.map((d) => d.date)).toEqual(["2026-01-01", "2026-01-02", "2026-01-06"]);
  });
  test("a half day counts as 0.5", () => {
    expect(workingDays({ ...base, start: "2026-01-02", end: "2026-01-02", halfDay: true })).toEqual([
      { date: "2026-01-02", portion: 0.5 },
    ]);
  });
  test("follows the org's own weekend, across a leap day", () => {
    const days = workingDays({ ...base, weekendDays: [5], start: "2028-02-24", end: "2028-03-01" });
    expect(days).toHaveLength(6);
    expect(days.some((d) => d.date === "2028-02-25")).toBe(false);
  });
});

describe("findDeductions", () => {
  const day = (date: string, extra: Partial<TakenDay> = {}): TakenDay => ({
    date,
    portion: 1,
    requestId: "r1",
    status: "approved",
    leaveTypeId: "annual",
    isPaid: true,
    ...extra,
  });
  const allow = (n: number) => () => n;
  const short = (days: TakenDay[], n: number) =>
    findDeductions(days, allow(n)).map((d) => `${d.date} ${d.portion} ${d.reason}`);

  test("approved paid leave within the allowance costs nothing", () => {
    expect(short([day("2026-01-01"), day("2026-01-02")], 2)).toEqual([]);
  });
  test("only the part over the allowance is deducted", () => {
    expect(short([day("2026-01-02"), day("2026-01-01")], 1.5)).toEqual(["2026-01-02 0.5 over_allowance"]);
  });
  test("each year has its own allowance", () => {
    expect(short([day("2026-12-31"), day("2027-01-01")], 1)).toEqual([]);
  });
  test("rejected, pending and unpaid leave is deducted and does not use the allowance", () => {
    expect(
      short(
        [
          day("2026-01-01", { status: "rejected" }),
          day("2026-01-02", { status: "pending" }),
          day("2026-01-05", { isPaid: false, leaveTypeId: "unpaid" }),
          day("2026-01-06"),
        ],
        1,
      ),
    ).toEqual(["2026-01-01 1 rejected", "2026-01-02 1 pending", "2026-01-05 1 unpaid_type"]);
  });
  test("a rejected request that was sent again and approved is not deducted", () => {
    expect(short([day("2026-01-01", { status: "rejected" }), day("2026-01-01", { requestId: "r2" })], 5)).toEqual([]);
  });
  test("one date is never deducted twice", () => {
    expect(
      short(
        [day("2026-01-01", { status: "rejected" }), day("2026-01-01", { requestId: "r2", status: "rejected" })],
        5,
      ),
    ).toEqual(["2026-01-01 1 rejected"]);
  });
});

describe("approvers", () => {
  const managers = new Map([["dev", "lead"], ["lead", "head"], ["head", null]]);
  test("the chain skips deactivated managers", () => {
    expect(approverChain("dev", managers, () => true)).toEqual(["lead", "head"]);
    expect(approverChain("dev", managers, (id) => id !== "lead")).toEqual(["head"]);
  });

  const ask = (userId: string, approvedBy: string[] = [], canDecideAny = false, chain = ["lead", "head"]) =>
    mayDecide({ userId, applicantId: "dev", canDecideAny, chain, approvedBy });
  test("levels are decided in order", () => {
    expect([ask("lead"), ask("head")]).toEqual([true, false]);
    expect([ask("lead", ["lead"]), ask("head", ["lead"])]).toEqual([false, true]);
  });
  test("nobody decides their own", () => {
    expect(ask("dev", [], true, [])).toBe(false);
  });
  test("someone who may decide any leave fills in, but not two levels that others could do", () => {
    expect(ask("hr", [], true)).toBe(true);
    expect(ask("hr", ["hr"], true)).toBe(false);
    expect(ask("hr", ["hr"], true, ["lead"])).toBe(true);
    expect(ask("other", [], false, [])).toBe(false);
  });
});
