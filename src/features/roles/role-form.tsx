"use client";

import { ActionForm } from "@/components/action-form";
import { Field } from "@/components/field";
import { Input } from "@/components/ui/input";
import { PERMISSIONS, PERMISSION_AREAS, type Permission } from "@/lib/permissions";
import { saveRoleAction } from "./actions";

type Props = {
  id: string | null;
  role: { name: string; description: string; permissions: Permission[] };
  /** Permissions the current user holds. Others are shown but cannot be changed. */
  held: Permission[];
  readOnly?: boolean;
};

export function RoleForm({ id, role, held, readOnly }: Props) {
  const fields = (
    <>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Name">
          {(p) => <Input {...p} name="name" defaultValue={role.name} disabled={readOnly} required />}
        </Field>
        <Field label="Description">
          {(p) => (
            <Input {...p} name="description" defaultValue={role.description} disabled={readOnly} />
          )}
        </Field>
      </div>
      {PERMISSION_AREAS.map(({ title, permissions }) => (
        <fieldset key={title} className="grid gap-2">
          <legend className="mb-2 text-sm font-semibold">{title}</legend>
          {permissions.map((p) => {
            const checked = role.permissions.includes(p);
            const locked = readOnly || !held.includes(p);
            return (
              <label key={p} className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  name={locked ? undefined : "permissions"}
                  value={p}
                  defaultChecked={checked}
                  disabled={locked}
                  className="size-4 accent-primary"
                />
                {PERMISSIONS[p]}
                {/* A disabled box is not submitted, so keep its value. */}
                {locked && checked && <input type="hidden" name="permissions" value={p} />}
              </label>
            );
          })}
        </fieldset>
      ))}
    </>
  );
  if (readOnly) return <div className="grid gap-6">{fields}</div>;
  return (
    <ActionForm
      action={saveRoleAction.bind(null, id)}
      submit={id ? "Save role" : "Create role"}
      next={id ? undefined : "/roles"}
      className="grid gap-6"
    >
      {fields}
    </ActionForm>
  );
}
