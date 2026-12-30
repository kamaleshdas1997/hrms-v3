import { notFound } from "next/navigation";
import { z } from "zod";

import { ActionForm } from "@/components/action-form";
import {
  changeSalaryAction,
  editUserAction,
  setRolesAction,
  setUserStatusAction,
} from "@/features/people/actions";
import { ProfileFields, RoleFields, SalaryFields } from "@/features/people/fields";
import { ResetPassword } from "@/features/people/reset-password";
import { SalaryHistory } from "@/features/people/salary-history";
import { StartDateField } from "@/features/people/start-date-field";
import { profileOptions } from "@/server/org/form-options";
import { getPerson } from "@/server/org/people";
import { listRoles } from "@/server/org/roles";
import { listSalaries } from "@/server/org/salaries";
import { listComponents } from "@/server/org/structure";
import { pageWithOrg } from "@/server/org/with-org";

export default async function PersonPage({ params }: PageProps<"/people/[id]">) {
  const id = z.uuid().safeParse((await params).id);
  if (!id.success) notFound();
  const data = await pageWithOrg("users.view", async ({ tx, member }) => {
    const person = await getPerson(tx, id.data);
    if (!person) return null;
    const can = member.permissions;
    return {
      person,
      self: person.id === member.employeeId,
      options: can.has("users.edit") ? await profileOptions(tx, person) : null,
      roles: can.has("roles.assign") ? await listRoles(tx) : null,
      salaries: can.has("salary.view") ? await listSalaries(tx, person.id) : null,
      components:
        can.has("salary.view") && can.has("salary.edit")
          ? (await listComponents(tx)).filter((c) => c.isActive)
          : null,
      canDeactivate: can.has("users.deactivate"),
      canReset: can.has("users.reset_password"),
    };
  });
  if (!data) notFound();
  const { person, self, options, roles, salaries, components } = data;
  const active = person.status === "active";

  return (
    <>
      <div className="grid gap-1">
        <h1 className="text-xl font-semibold">{person.fullName}</h1>
        <p className="text-sm text-muted-foreground">
          {person.email}
          {active ? "" : ", deactivated"}
        </p>
      </div>

      <Section title="Profile">
        {options ? (
          <ActionForm action={editUserAction.bind(null, person.id)} submit="Save profile" className="grid max-w-3xl gap-4">
            <ProfileFields options={options} person={person} />
          </ActionForm>
        ) : (
          <p className="text-sm">
            {[person.designation, person.department, person.group].filter(Boolean).join(", ")}
          </p>
        )}
      </Section>

      <Section title="Roles">
        {roles ? (
          <ActionForm action={setRolesAction.bind(null, person.id)} submit="Save roles">
            <RoleFields roles={roles} chosen={person.roles.map((r) => r.id)} />
          </ActionForm>
        ) : (
          <p className="text-sm">{person.roles.map((r) => r.name).join(", ")}</p>
        )}
      </Section>

      {salaries && (
        <Section title="Salary">
          <SalaryHistory salaries={salaries} />
          {components && (
            <details>
              <summary className="cursor-pointer text-sm font-medium">Change salary</summary>
              <ActionForm action={changeSalaryAction.bind(null, person.id)} submit="Add new salary" className="grid gap-4 pt-4">
                <StartDateField />
                <SalaryFields key={salaries[0]?.id} components={components} current={salaries[0]} />
              </ActionForm>
            </details>
          )}
        </Section>
      )}

      {!self && (data.canReset || data.canDeactivate) && (
        <Section title="Access">
          {data.canReset && active && <ResetPassword id={person.id} />}
          {data.canDeactivate && (
            <ActionForm
              action={setUserStatusAction.bind(null, person.id, active ? "deactivated" : "active")}
              submit={active ? "Deactivate user" : "Reactivate user"}
              variant="outline"
              confirm={
                active
                  ? "Deactivate this user? They lose access at once. Their records are kept."
                  : "Give this user access again?"
              }
            />
          )}
        </Section>
      )}
    </>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="grid gap-4 border-t pt-6">
      <h2 className="font-semibold">{title}</h2>
      {children}
    </section>
  );
}
