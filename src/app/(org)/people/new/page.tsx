import Link from "next/link";

import { CreateUserForm } from "@/features/people/create-user-form";
import { profileOptions } from "@/server/org/form-options";
import { listRoles } from "@/server/org/roles";
import { listComponents } from "@/server/org/structure";
import { pageWithOrg } from "@/server/org/with-org";

export default async function NewUserPage() {
  const data = await pageWithOrg(
    ["users.create", "roles.assign", "salary.edit"],
    async ({ tx, org }) => ({
      domain: org.domain,
      options: await profileOptions(tx),
      roles: (await listRoles(tx)).map(({ id, name }) => ({ id, name })),
      components: (await listComponents(tx)).filter((c) => c.isActive),
    }),
  );
  const missing = !data.options.departments.length || !data.options.designations.length;
  return (
    <>
      <h1 className="text-xl font-semibold">Create user</h1>
      {missing ? (
        <p className="text-sm">
          Add at least one <Link href="/departments" className="underline">department</Link> and one{" "}
          <Link href="/designations" className="underline">designation</Link> first.
        </p>
      ) : (
        <CreateUserForm {...data} />
      )}
    </>
  );
}
