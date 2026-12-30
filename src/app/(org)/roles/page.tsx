import Link from "next/link";

import { Button } from "@/components/ui/button";
import { Cell, Row, Table, TableHead } from "@/components/ui/table";
import { listRoles } from "@/server/org/roles";
import { pageWithOrg } from "@/server/org/with-org";

export default async function RolesPage() {
  const { roles, canManage } = await pageWithOrg("roles.view", async ({ tx, member }) => ({
    roles: await listRoles(tx),
    canManage: member.permissions.has("roles.manage"),
  }));
  return (
    <>
      <div className="flex items-center justify-between gap-4">
        <h1 className="text-xl font-semibold">Roles</h1>
        {canManage && (
          <Button asChild>
            <Link href="/roles/new">Create role</Link>
          </Button>
        )}
      </div>
      <Table>
        <TableHead columns={["Name", "Description", "Active users"]} />
        <tbody>
          {roles.map((r) => (
            <Row key={r.id}>
              <Cell className="font-medium">
                <Link href={`/roles/${r.id}`} className="underline-offset-4 hover:underline">
                  {r.name}
                </Link>
                {r.isLocked && <span className="text-muted-foreground"> (locked)</span>}
              </Cell>
              <Cell>{r.description}</Cell>
              <Cell>{r.users}</Cell>
            </Row>
          ))}
        </tbody>
      </Table>
    </>
  );
}
