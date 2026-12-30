import { z } from "zod";

import { RoleForm } from "@/features/roles/role-form";
import { getRole } from "@/server/org/roles";
import { pageWithOrg } from "@/server/org/with-org";

export default async function NewRolePage({ searchParams }: PageProps<"/roles/new">) {
  const copy = z.uuid().safeParse((await searchParams).copy);
  const { source, held } = await pageWithOrg("roles.manage", async ({ tx, member }) => ({
    source: copy.success ? await getRole(tx, copy.data) : null,
    held: [...member.permissions],
  }));
  const role = {
    name: source ? `${source.name} copy` : "",
    description: source?.description ?? "",
    permissions: source?.permissions.filter((p) => held.includes(p)) ?? [],
  };
  return (
    <>
      <h1 className="text-xl font-semibold">Create role</h1>
      <RoleForm id={null} role={role} held={held} />
    </>
  );
}
