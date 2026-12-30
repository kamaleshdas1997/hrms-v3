import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";

import { Button } from "@/components/ui/button";
import { RoleForm } from "@/features/roles/role-form";
import { getRole } from "@/server/org/roles";
import { pageWithOrg } from "@/server/org/with-org";

export default async function RolePage({ params }: PageProps<"/roles/[id]">) {
  const id = z.uuid().safeParse((await params).id);
  if (!id.success) notFound();
  const { role, held } = await pageWithOrg("roles.view", async ({ tx, member }) => ({
    role: await getRole(tx, id.data),
    held: [...member.permissions],
  }));
  if (!role) notFound();
  const canManage = held.includes("roles.manage");
  return (
    <>
      <div className="flex items-center justify-between gap-4">
        <h1 className="text-xl font-semibold">{role.name}</h1>
        {canManage && (
          <Button asChild variant="outline">
            <Link href={`/roles/new?copy=${role.id}`}>Copy role</Link>
          </Button>
        )}
      </div>
      {role.isLocked && (
        <p className="text-sm text-muted-foreground">
          This role is locked, so the organisation always has someone with full access.
        </p>
      )}
      <RoleForm id={role.id} role={role} held={held} readOnly={role.isLocked || !canManage} />
    </>
  );
}
