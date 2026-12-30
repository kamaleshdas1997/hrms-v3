import { Cell, Row, Table, TableHead } from "@/components/ui/table";
import type { Salary } from "@/server/org/salaries";

const amount = (c: Salary["components"][number]) =>
  `${c.type === "deduction" ? "−" : "+"} ${c.name} ${c.value}${c.calculation === "percentage" ? "%" : ""}`;

export function SalaryHistory({ salaries }: { salaries: Salary[] }) {
  if (!salaries.length) return <p className="text-sm text-muted-foreground">No salary yet.</p>;
  return (
    <Table>
      <TableHead columns={["From", "Monthly base pay", "Components"]} />
      <tbody>
        {salaries.map((s) => (
          <Row key={s.id}>
            <Cell className="whitespace-nowrap">{s.effectiveFrom}</Cell>
            <Cell>{s.basePay}</Cell>
            <Cell>{s.components.map(amount).join(", ") || "None"}</Cell>
          </Row>
        ))}
      </tbody>
    </Table>
  );
}
