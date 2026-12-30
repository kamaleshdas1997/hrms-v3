"use client";

import { useState } from "react";

import { Field } from "@/components/field";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";

export type Option = { id: string; name: string };

export type ProfileOptions = { departments: Option[]; designations: Option[]; groups: Option[] };

type Profile = {
  fullName: string;
  departmentId: string | null;
  designationId: string | null;
  groupId: string | null;
  joinedOn: string | null;
};

export function ProfileFields({ options, person }: { options: ProfileOptions; person?: Profile }) {
  const choice = (name: "departmentId" | "designationId", label: string, list: Option[]) => (
    <Field label={label}>
      {(p) => (
        <Select {...p} name={name} defaultValue={person?.[name] ?? ""} required>
          <option value="" disabled>
            Choose
          </option>
          {list.map((o) => (
            <option key={o.id} value={o.id}>
              {o.name}
            </option>
          ))}
        </Select>
      )}
    </Field>
  );
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <Field label="Full name">
        {(p) => <Input {...p} name="fullName" defaultValue={person?.fullName} required />}
      </Field>
      <Field label="Joining date">
        {(p) => (
          <Input {...p} name="joinedOn" type="date" defaultValue={person?.joinedOn ?? ""} required />
        )}
      </Field>
      {choice("departmentId", "Department", options.departments)}
      {choice("designationId", "Designation", options.designations)}
      <Field label="Group" hint="Its manager approves this person's leave.">
        {(p) => (
          <Select {...p} name="groupId" defaultValue={person?.groupId ?? ""}>
            <option value="">No group</option>
            {options.groups.map((o) => (
              <option key={o.id} value={o.id}>
                {o.name}
              </option>
            ))}
          </Select>
        )}
      </Field>
    </div>
  );
}

export function RoleFields({ roles, chosen = [] }: { roles: Option[]; chosen?: string[] }) {
  return (
    <fieldset className="grid gap-2">
      <legend className="mb-2 text-sm font-medium">Roles</legend>
      {roles.map((r) => (
        <label key={r.id} className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            name="roleIds"
            value={r.id}
            defaultChecked={chosen.includes(r.id)}
            className="size-4 accent-primary"
          />
          {r.name}
        </label>
      ))}
    </fieldset>
  );
}

export type ComponentOption = Option & {
  type: "addition" | "deduction";
  calculation: "fixed" | "percentage";
  defaultValue: string;
};

type Current = { basePay: string; components: { componentId: string; value: string }[] };

export function SalaryFields({
  components,
  current,
}: {
  components: ComponentOption[];
  current?: Current;
}) {
  const valueOf = (id: string) => current?.components.find((c) => c.componentId === id)?.value;
  const [chosen, setChosen] = useState(
    () => new Set(components.filter((c) => valueOf(c.id) !== undefined).map((c) => c.id)),
  );
  return (
    <div className="grid gap-4">
      <div className="max-w-xs">
        <Field label="Monthly base pay">
          {(p) => (
            <Input {...p} name="basePay" inputMode="decimal" defaultValue={current?.basePay} required />
          )}
        </Field>
      </div>
      {components.length > 0 && (
        <fieldset className="grid gap-2">
          <legend className="mb-2 text-sm font-medium">Salary components</legend>
          {components.map((c) => (
            <div key={c.id} className="flex flex-wrap items-center gap-3">
              <label className="flex w-72 items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  name="componentIds"
                  value={c.id}
                  checked={chosen.has(c.id)}
                  onChange={(e) => {
                    const next = new Set(chosen);
                    if (e.target.checked) next.add(c.id);
                    else next.delete(c.id);
                    setChosen(next);
                  }}
                  className="size-4 accent-primary"
                />
                {c.name} ({c.type}
                {c.calculation === "percentage" ? ", % of base" : ""})
              </label>
              <Input
                name={`value-${c.id}`}
                aria-label={`${c.name} value`}
                inputMode="decimal"
                defaultValue={valueOf(c.id) ?? c.defaultValue}
                disabled={!chosen.has(c.id)}
                className="w-32"
              />
            </div>
          ))}
        </fieldset>
      )}
    </div>
  );
}
