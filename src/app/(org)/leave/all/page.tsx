import Link from "next/link";
import { z } from "zod";

import { Cell, Row, Table, TableHead } from "@/components/ui/table";
import { datesText, daysText } from "@/features/leave/request-text";
import { listAllLeave } from "@/server/org/leave";
import { pageWithOrg } from "@/server/org/with-org";

export default async function AllLeavePage({ searchParams }: PageProps<"/leave/all">) {
  const year = z.coerce
    .number()
    .int()
    .min(2000)
    .max(2100)
    .catch(new Date().getUTCFullYear())
    .parse((await searchParams).year);
  const rows = await pageWithOrg("leave.view_all", ({ tx }) => listAllLeave(tx, year));
  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-xl font-semibold">Everyone&apos;s leave in {year}</h1>
        <nav aria-label="Year" className="flex gap-4 text-sm underline underline-offset-4">
          <Link href={`/leave/all?year=${year - 1}`}>{year - 1}</Link>
          <Link href={`/leave/all?year=${year + 1}`}>{year + 1}</Link>
        </nav>
      </div>
      {rows.length === 0 ? (
        <p className="text-sm text-muted-foreground">No leave in this year.</p>
      ) : (
        <Table>
          <TableHead columns={["Name", "Type", "Dates", "Days", "Status", "Deducted from pay"]} />
          <tbody>
            {rows.map((r) => (
              <Row key={r.id}>
                <Cell className="font-medium">{r.employee}</Cell>
                <Cell>{r.type}</Cell>
                <Cell className="whitespace-nowrap">{datesText(r)}</Cell>
                <Cell>{Number(r.days)}</Cell>
                <Cell className="capitalize">{r.status}</Cell>
                <Cell>
                  {r.deducted ? daysText(r.deducted) : "None"}
                  {r.flagged && <strong className="text-destructive"> Flagged</strong>}
                </Cell>
              </Row>
            ))}
          </tbody>
        </Table>
      )}
      <p className="max-w-prose text-sm text-muted-foreground">
        Flagged days are rejected, still waiting, or over the yearly allowance. Payroll can keep,
        reduce or waive each deduction.
      </p>
    </>
  );
}
