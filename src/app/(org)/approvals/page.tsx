import { DecideForms } from "@/features/leave/decide-form";
import { History, datesText, daysText } from "@/features/leave/request-text";
import { listToDecide } from "@/server/org/leave";
import { pageWithOrg } from "@/server/org/with-org";

export default async function ApprovalsPage() {
  const requests = await pageWithOrg(null, listToDecide);
  return (
    <>
      <h1 className="text-xl font-semibold">Approvals</h1>
      {requests.length === 0 && (
        <p className="text-sm text-muted-foreground">Nothing is waiting for you.</p>
      )}
      <ul className="grid gap-4">
        {requests.map((r) => (
          <li key={r.id} className="grid gap-4 rounded-lg border p-4">
            <div className="grid gap-1">
              <h2 className="text-sm font-semibold">{r.employee}</h2>
              <p className="text-sm">
                {r.type}, {datesText(r)} ({daysText(r.days)})
              </p>
              <p className="text-sm">{r.reason}</p>
              <p className="text-sm text-muted-foreground">
                {r.left === null
                  ? "Unpaid leave"
                  : Number(r.days) > r.left
                    ? `Only ${daysText(Math.max(0, r.left))} left, so the rest would be unpaid`
                    : `${daysText(r.left)} left before this request`}
              </p>
              <History request={r} />
            </div>
            <DecideForms id={r.id} level={r.history.length + 1} />
          </li>
        ))}
      </ul>
    </>
  );
}
