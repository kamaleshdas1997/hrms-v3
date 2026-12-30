import { ActionForm } from "@/components/action-form";
import { ActiveBox } from "@/components/active-box";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { addComponentAction, editComponentAction } from "@/features/structure/actions";
import { listComponents } from "@/server/org/structure";
import { pageWithOrg } from "@/server/org/with-org";

const ROW = "flex flex-wrap items-center gap-3";

export default async function SalaryComponentsPage() {
  const rows = await pageWithOrg("salary_components.manage", ({ tx }) => listComponents(tx));
  return (
    <>
      <div className="grid gap-1">
        <h1 className="text-xl font-semibold">Salary components</h1>
        <p className="max-w-prose text-sm text-muted-foreground">
          Percentages are of base pay. The value here is a starting point, and you can change it for
          each person.
        </p>
      </div>
      <ActionForm action={addComponentAction} submit="Add component" clear className={ROW}>
        <Input name="name" aria-label="Component name" placeholder="Name" required className="w-52" />
        <Select name="type" aria-label="Type" className="w-36">
          <option value="addition">Addition</option>
          <option value="deduction">Deduction</option>
        </Select>
        <Select name="calculation" aria-label="Calculation" className="w-44">
          <option value="fixed">Fixed amount</option>
          <option value="percentage">% of base pay</option>
        </Select>
        <Input name="defaultValue" aria-label="Value" placeholder="Value" inputMode="decimal" required className="w-28" />
      </ActionForm>
      <ul className="grid gap-3">
        {rows.map((c) => (
          <li key={c.id}>
            <ActionForm action={editComponentAction.bind(null, c.id)} submit="Save" variant="outline" className={ROW}>
              <Input name="name" aria-label="Component name" defaultValue={c.name} required className="w-52" />
              <span className="w-56 text-sm">
                {c.type === "addition" ? "Addition" : "Deduction"},{" "}
                {c.calculation === "fixed" ? "fixed amount" : "% of base pay"}
              </span>
              <Input name="defaultValue" aria-label="Value" defaultValue={c.defaultValue} inputMode="decimal" required className="w-28" />
              <ActiveBox defaultChecked={c.isActive} />
            </ActionForm>
          </li>
        ))}
      </ul>
    </>
  );
}
