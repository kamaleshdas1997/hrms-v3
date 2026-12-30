import Link from "next/link";

import { ActionForm } from "@/components/action-form";
import { Button } from "@/components/ui/button";
import { Cell, Row, Table, TableHead } from "@/components/ui/table";
import { cancelAction } from "@/features/leave/actions";
import { ApplyForm } from "@/features/leave/apply-form";
import { History, datesText, daysText } from "@/features/leave/request-text";
import { canCancel, listBalances, listLeaveTypes, listMyLeave } from "@/server/org/leave";
import { pageWithOrg } from "@/server/org/with-org";

export default async function MyLeavePage() {
  const year = new Date().getUTCFullYear();
  const { balances, requests, types, canApply, canSeeAll } = await pageWithOrg(null, async (ctx) => ({
    balances: await listBalances(ctx.tx, ctx.member.employeeId, year),
    requests: await listMyLeave(ctx),
    types: (await listLeaveTypes(ctx.tx)).filter((t) => t.isActive),
    canApply: ctx.member.permissions.has("leave.apply"),
    canSeeAll: ctx.member.permissions.has("leave.view_all"),
  }));
  return (
    <>
      <div className="flex items-center justify-between gap-4">
        <h1 className="text-xl font-semibold">My leave</h1>
        {canSeeAll && (
          <Button asChild variant="outline">
            <Link href="/leave/all">Everyone&apos;s leave</Link>
          </Button>
        )}
      </div>

      {balances.length > 0 && (
        <section className="grid gap-3">
          <h2 className="font-semibold">Balance for {year}</h2>
          <Table>
            <TableHead columns={["Type", "Allowance", "Approved", "Waiting", "Left"]} />
            <tbody>
              {balances.map((b) => (
                <Row key={b.leaveTypeId}>
                  <Cell className="font-medium">{b.type}</Cell>
                  <Cell>{b.isPaid ? b.allowance : "Unpaid"}</Cell>
                  <Cell>{b.approved}</Cell>
                  <Cell>{b.pending}</Cell>
                  <Cell>{b.isPaid ? Math.max(0, b.allowance - b.approved) : ""}</Cell>
                </Row>
              ))}
            </tbody>
          </Table>
        </section>
      )}

      {canApply && (
        <section className="grid gap-3">
          <h2 className="font-semibold">Apply for leave</h2>
          {types.length ? (
            <ApplyForm types={types} />
          ) : (
            <p className="text-sm text-muted-foreground">No leave types have been set up yet.</p>
          )}
        </section>
      )}

      <section className="grid gap-3">
        <h2 className="font-semibold">My requests</h2>
        {requests.length === 0 && <p className="text-sm text-muted-foreground">No requests yet.</p>}
        <ul className="grid gap-3">
          {requests.map((r) => (
            <li key={r.id} className="flex flex-wrap items-start justify-between gap-4 rounded-lg border p-4">
              <div className="grid gap-1">
                <p className="text-sm font-medium">
                  {r.type}, {datesText(r)} ({daysText(r.days)})
                </p>
                <p className="text-sm">
                  <span className="capitalize">{r.status}</span>. {r.reason}
                </p>
                <History request={r} />
              </div>
              {canCancel(r) && (
                <ActionForm
                  action={cancelAction.bind(null, r.id)}
                  submit="Cancel request"
                  variant="outline"
                  confirm="Cancel this request?"
                />
              )}
            </li>
          ))}
        </ul>
      </section>
    </>
  );
}
