import Link from "next/link";

import { Button } from "@/components/ui/button";
import { Cell, Row, Table, TableHead } from "@/components/ui/table";
import { listPeople } from "@/server/org/people";
import { pageWithOrg } from "@/server/org/with-org";

export default async function PeoplePage() {
  const { people, canCreate } = await pageWithOrg("users.view", async ({ tx, member }) => ({
    people: await listPeople(tx),
    canCreate: (["users.create", "roles.assign", "salary.edit"] as const).every((p) =>
      member.permissions.has(p),
    ),
  }));
  return (
    <>
      <div className="flex items-center justify-between gap-4">
        <h1 className="text-xl font-semibold">Users</h1>
        {canCreate && (
          <Button asChild>
            <Link href="/people/new">Create user</Link>
          </Button>
        )}
      </div>
      <Table>
        <TableHead columns={["Name", "Email", "Department", "Designation", "Group", "Status"]} />
        <tbody>
          {people.map((p) => (
            <Row key={p.id}>
              <Cell className="font-medium">
                <Link href={`/people/${p.id}`} className="underline-offset-4 hover:underline">
                  {p.fullName}
                </Link>
              </Cell>
              <Cell>{p.email}</Cell>
              <Cell>{p.department}</Cell>
              <Cell>{p.designation}</Cell>
              <Cell>{p.group}</Cell>
              <Cell className="capitalize">{p.status}</Cell>
            </Row>
          ))}
        </tbody>
      </Table>
    </>
  );
}
