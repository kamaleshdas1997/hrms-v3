import { ActionForm } from "@/components/action-form";
import { ActiveBox } from "@/components/active-box";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { addLeaveTypeAction, editLeaveTypeAction } from "@/features/leave/actions";
import { listLeaveTypes } from "@/server/org/leave";
import { pageWithOrg } from "@/server/org/with-org";

type LeaveType = Awaited<ReturnType<typeof listLeaveTypes>>[number];
const ROW = "flex flex-wrap items-center gap-3";

function Limits({ type }: { type?: LeaveType }) {
  return (
    <>
      <label className="flex items-center gap-2 text-sm">
        <Input
          name="yearlyAllowance"
          inputMode="decimal"
          defaultValue={type ? Number(type.yearlyAllowance) : ""}
          required
          className="w-20"
        />
        days a year
      </label>
      <Select name="approvalLevels" aria-label="Approvals needed" defaultValue={type?.approvalLevels ?? 1} className="w-36">
        {[1, 2, 3, 4, 5].map((n) => (
          <option key={n} value={n}>
            {n} {n === 1 ? "approval" : "approvals"}
          </option>
        ))}
      </Select>
    </>
  );
}

export default async function LeaveTypesPage() {
  const types = await pageWithOrg("leave_types.manage", ({ tx }) => listLeaveTypes(tx));
  return (
    <>
      <div className="grid gap-1">
        <h1 className="text-xl font-semibold">Leave types</h1>
        <p className="max-w-prose text-sm text-muted-foreground">
          Paid days over the allowance are deducted from pay. A new allowance applies to people who
          have not yet applied for that type this year.
        </p>
      </div>
      <ActionForm action={addLeaveTypeAction} submit="Add leave type" clear className={ROW}>
        <Input name="name" aria-label="Leave type name" placeholder="Name" required className="w-52" />
        <Select name="isPaid" aria-label="Paid or unpaid" className="w-28">
          <option value="yes">Paid</option>
          <option value="no">Unpaid</option>
        </Select>
        <Limits />
      </ActionForm>
      <ul className="grid gap-3">
        {types.map((t) => (
          <li key={t.id}>
            <ActionForm action={editLeaveTypeAction.bind(null, t.id)} submit="Save" variant="outline" className={ROW}>
              <Input name="name" aria-label="Leave type name" defaultValue={t.name} required className="w-52" />
              <span className="w-28 px-3 text-sm">{t.isPaid ? "Paid" : "Unpaid"}</span>
              <Limits type={t} />
              <ActiveBox defaultChecked={t.isActive} />
            </ActionForm>
          </li>
        ))}
      </ul>
    </>
  );
}
