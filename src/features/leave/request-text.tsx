import type { listMyLeave } from "@/server/org/leave";

type Request = Awaited<ReturnType<typeof listMyLeave>>[number];

export const daysText = (days: string | number) =>
  `${Number(days)} ${Number(days) === 1 || Number(days) === 0.5 ? "day" : "days"}`;

export const datesText = (r: { startDate: string; endDate: string }) =>
  r.startDate === r.endDate ? r.startDate : `${r.startDate} to ${r.endDate}`;

/** What has happened so far, such as "Approved by Asha". */
export function History({ request }: { request: Pick<Request, "history" | "status" | "levels"> }) {
  const { history, status, levels } = request;
  return (
    <ul className="grid gap-1 text-sm text-muted-foreground">
      {history.map((h) => (
        <li key={h.level}>
          {h.decision === "approved" ? "Approved" : "Rejected"} by {h.by}
          {h.comment && `: ${h.comment}`}
        </li>
      ))}
      {status === "pending" && levels > 1 && (
        <li>
          Waiting for approval {history.length + 1} of {levels}
        </li>
      )}
    </ul>
  );
}
