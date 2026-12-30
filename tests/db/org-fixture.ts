import { departments, designations, employeeRoles, employees, groupMembers, groups, roles } from "@/db/org/schema";
import type { OrgInfo } from "@/server/auth/resolve-actor";
import { runInOrg } from "@/server/db/run-in-org";
import type { OrgContext } from "@/server/org/context";
import { permissionsOf } from "@/server/org/permissions";
import { loadOrgMigrations } from "@/server/provisioning/org-migrations";
import { provisionOrg } from "@/server/provisioning/provision-org";
import { createTestDatabase } from "./test-database";

/** An org with a database, and short helpers to add people and act as them. */
export async function createOrgFixture() {
  const t = await createTestDatabase();
  const { id, schemaName } = await provisionOrg(
    t.admin,
    { name: "Acme", contactEmail: "a@b.test", domain: "acme.test" },
    await loadOrgMigrations(),
  );
  const org: OrgInfo = { id, name: "Acme", domain: "acme.test", schemaName };
  const place = await runInOrg(t.db, schemaName, async (tx) => {
    const [department] = await tx.insert(departments).values({ name: "Tech" }).returning();
    const [designation] = await tx.insert(designations).values({ name: "Dev" }).returning();
    return { departmentId: department.id, designationId: designation.id };
  });

  return {
    ...t,
    org,
    /** Adds a person directly, without a login. */
    addPerson(name: string, role: string, joinedOn = "2026-01-01") {
      return runInOrg(t.db, schemaName, async (tx) => {
        const [person] = await tx
          .insert(employees)
          .values({ fullName: name, email: `${name}@acme.test`, accountId: crypto.randomUUID(), joinedOn, ...place })
          .returning();
        const role_ = (await tx.select().from(roles)).find((r) => r.name === role)!;
        await tx.insert(employeeRoles).values({ employeeId: person.id, roleId: role_.id });
        return person.id;
      });
    },
    addGroup(name: string, managerId: string, members: string[]) {
      return runInOrg(t.db, schemaName, async (tx) => {
        const [group] = await tx.insert(groups).values({ name, kind: "employee", managerId }).returning();
        await tx.insert(groupMembers).values(members.map((employeeId) => ({ employeeId, groupId: group.id })));
      });
    },
    /** Runs as one person, with the permissions their roles really give them. */
    as<T>(employeeId: string, fn: (ctx: OrgContext) => Promise<T>, db = t.db) {
      return runInOrg(db, schemaName, async (tx) =>
        fn({
          tx,
          org,
          member: { employeeId, fullName: "", permissions: await permissionsOf(tx, employeeId) },
        }),
      );
    },
  };
}
