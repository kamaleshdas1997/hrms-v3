/** Leave rules with no database access. Dates are "YYYY-MM-DD" and days come in halves. */

export type LeaveDay = { date: string; portion: number };

const DAY = 24 * 60 * 60 * 1000;

/** The days a request uses, leaving out weekends and holidays. */
export function workingDays(input: {
  start: string;
  end: string;
  halfDay: boolean;
  weekendDays: number[];
  holidays: ReadonlySet<string>;
}): LeaveDay[] {
  const days: LeaveDay[] = [];
  for (let t = Date.parse(input.start); t <= Date.parse(input.end); t += DAY) {
    const day = new Date(t);
    const date = day.toISOString().slice(0, 10);
    if (input.weekendDays.includes(day.getUTCDay()) || input.holidays.has(date)) continue;
    days.push({ date, portion: input.halfDay ? 0.5 : 1 });
  }
  return days;
}

export type TakenDay = LeaveDay & {
  requestId: string;
  status: "approved" | "pending" | "rejected";
  leaveTypeId: string;
  isPaid: boolean;
};

/** Why a day is not paid. Every reason except an approved unpaid type is flagged for review. */
export type DeductionReason = "unpaid_type" | "over_allowance" | "pending" | "rejected";

export type Deduction = LeaveDay & { requestId: string; reason: DeductionReason };

export const isFlagged = (reason: DeductionReason) => reason !== "unpaid_type";

/**
 * Works out which of one employee's leave days cost them pay.
 *
 * Pass every day of each year involved, because allowances are counted per year. The
 * earliest days use the allowance first. If several requests cover one date, for example
 * a rejected one that was sent again, the date is counted once and approval wins.
 */
export function findDeductions(
  days: TakenDay[],
  allowanceFor: (leaveTypeId: string, year: number) => number,
): Deduction[] {
  const order = { approved: 0, pending: 1, rejected: 2 };
  const sorted = days.toSorted(
    (a, b) =>
      order[a.status] - order[b.status] ||
      a.date.localeCompare(b.date) ||
      a.requestId.localeCompare(b.requestId),
  );
  const covered = new Map<string, number>();
  const used = new Map<string, number>();
  const result: Deduction[] = [];

  for (const day of sorted) {
    const before = covered.get(day.date) ?? 0;
    const portion = Math.min(day.portion, 1 - before);
    if (portion <= 0) continue;
    covered.set(day.date, before + portion);

    const add = (amount: number, reason: DeductionReason) => {
      if (amount > 0) {
        result.push({ requestId: day.requestId, date: day.date, portion: amount, reason });
      }
    };
    if (day.status !== "approved") add(portion, day.status);
    else if (!day.isPaid) add(portion, "unpaid_type");
    else {
      const year = Number(day.date.slice(0, 4));
      const key = `${day.leaveTypeId} ${year}`;
      const usedBefore = used.get(key) ?? 0;
      const left = Math.max(0, allowanceFor(day.leaveTypeId, year) - usedBefore);
      used.set(key, usedBefore + portion);
      add(portion - Math.min(portion, left), "over_allowance");
    }
  }
  return result.sort((a, b) => a.date.localeCompare(b.date));
}

/**
 * Who approves at each level, nearest first. Deactivated managers are skipped, so their
 * level moves up. The applicant is never included.
 */
export function approverChain(
  employeeId: string,
  managerOf: ReadonlyMap<string, string | null>,
  isActive: (id: string) => boolean,
): string[] {
  const chain: string[] = [];
  const seen = new Set([employeeId]);
  let current = managerOf.get(employeeId);
  while (current && !seen.has(current)) {
    seen.add(current);
    if (isActive(current)) chain.push(current);
    current = managerOf.get(current);
  }
  return chain;
}

/**
 * Whether someone may decide the next level of a request.
 *
 * The approver for that level always may. So may anyone allowed to decide any leave, but
 * they cannot fill two levels alone while the second has an approver of its own.
 */
export function mayDecide(input: {
  userId: string;
  applicantId: string;
  canDecideAny: boolean;
  chain: string[];
  /** People who approved earlier levels, in order. */
  approvedBy: string[];
}) {
  const { userId, applicantId, chain, approvedBy } = input;
  if (userId === applicantId) return false;
  const approver = chain[approvedBy.length];
  if (approver === userId) return true;
  return input.canDecideAny && (!approver || !approvedBy.includes(userId));
}
