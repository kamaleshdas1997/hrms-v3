import { eq, sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, test } from "vitest";

import { auditLog, departments, designations, employees, roles, salaryComponents } from "@/db/org/schema";
import { accounts } from "@/db/platform/schema";
import { ORG_ADMIN_ROLE, type Permission } from "@/lib/permissions";
import { EmailInUseError, type LoginAdmin } from "@/server/auth/login-admin";
import { type OrgInfo, resolveActor } from "@/server/auth/resolve-actor";
import { runInOrg } from "@/server/db/run-in-org";
import { type OrgContext, UserError } from "@/server/org/context";
import * as people from "@/server/org/people";
import { PermissionError, permissionsOf } from "@/server/org/permissions";
import { getRole, saveRole } from "@/server/org/roles";
import { addSalary, listSalaries } from "@/server/org/salaries";
import { editComponent, listGroups, saveGroup } from "@/server/org/structure";
import { onboardOrg } from "@/server/provisioning/onboard-org";
import { loadOrgMigrations } from "@/server/provisioning/org-migrations";
import { createTestDatabase } from "./test-database";

const logins = new Map<string, string>();
let failLogin: Error | null = null;
const fake: LoginAdmin = {
  async create({ id, password }) {
    if (failLogin) throw failLogin;
    logins.set(id, password);
  },
  async setPassword(id, password) {
    logins.set(id, password);
  },
  async remove(id) {
    logins.delete(id);
  },
};

let t: Awaited<ReturnType<typeof createTestDatabase>>;
let org: OrgInfo;
let adminId: string;
const ids: Record<string, string> = {};

/** Runs as one employee, with the permissions their roles really give them. */
function as<T>(employeeId: string, fn: (ctx: OrgContext) => Promise<T>, db = t.db) {
  return runInOrg(db, org.schemaName, async (tx) =>
    fn({
      tx,
      org,
      member: { employeeId, fullName: "x", permissions: await permissionsOf(tx, employeeId) },
    }),
  );
}
const asAdmin = <T>(fn: (ctx: OrgContext) => Promise<T>) => as(adminId, fn);

const newUser = (name: string, role: string, extra = {}) => ({
  fullName: name,
  email: `${name.toLowerCase()}@acme.test`,
  departmentId: ids.department,
  designationId: ids.designation,
  groupId: null,
  joinedOn: "2026-01-15",
  roleIds: [ids[role]],
  salary: { basePay: "40000", components: [{ componentId: ids.housing, value: "40" }] },
  ...extra,
});

async function create(name: string, role: string, extra = {}) {
  await asAdmin((ctx) => people.createUser(ctx, fake, newUser(name, role, extra)));
  const [row] = await asAdmin(({ tx }) =>
    tx.select().from(employees).where(eq(employees.fullName, name)),
  );
  return row.id;
}
const accountOf = async (email: string) =>
  (await t.db.select().from(accounts).where(eq(accounts.email, email)))[0];

beforeAll(async () => {
  t = await createTestDatabase();
  const deps = { admin: t.admin, logins: fake, migrations: await loadOrgMigrations() };
  const { orgId } = await onboardOrg(
    deps,
    { name: "Acme", contactEmail: "a@b.test", domain: "acme.test" },
    crypto.randomUUID(),
  );
  const [row] = await t.admin`select schema_name from platform.organizations`;
  org = { id: orgId, name: "Acme", domain: "acme.test", schemaName: row.schema_name };
  await runInOrg(t.db, org.schemaName, async (tx) => {
    adminId = (await tx.select().from(employees))[0].id;
    for (const r of await tx.select().from(roles)) ids[r.name] = r.id;
    [{ id: ids.department }] = await tx.insert(departments).values({ name: "Tech" }).returning();
    [{ id: ids.designation }] = await tx.insert(designations).values({ name: "Dev" }).returning();
    [{ id: ids.housing }] = await tx
      .insert(salaryComponents)
      .values({ name: "Housing", type: "addition", calculation: "percentage", defaultValue: "40" })
      .returning();
  });
});
afterAll(() => t?.drop());

describe("creating users", () => {
  test("saves the login, role, group and salary together", async () => {
    const id = await create("Asha", "Employee");
    const account = await accountOf("asha@acme.test");
    expect(account).toMatchObject({ orgId: org.id, mustChangePassword: true });
    expect(logins.has(account.authUserId)).toBe(true);
    expect(await resolveActor(t.db, account.authUserId)).toMatchObject({ kind: "password_change" });
    const [salary] = await asAdmin(({ tx }) => listSalaries(tx, id));
    expect(salary).toMatchObject({ basePay: "40000.00", effectiveFrom: "2026-01-15" });
    expect(salary.components).toMatchObject([{ name: "Housing", value: "40.00" }]);
  });

  test.each([
    ["an email outside the domain", { email: "x@other.test" }, "must end with @acme.test"],
    ["a lookalike domain", { email: "x@evilacme.test" }, "must end with @acme.test"],
    ["an email in use", { email: "asha@acme.test" }, "already uses this email"],
    ["more than 100 percent", { salary: { basePay: "1", components: [{ componentId: "housing", value: "101" }] } }, "more than 100%"],
  ])("refuses %s and saves nothing", async (_, extra, message) => {
    const fixed = structuredClone(extra) as { salary?: { components: { componentId: string }[] } };
    if (fixed.salary) fixed.salary.components[0].componentId = ids.housing;
    const before = await t.db.$count(accounts);
    await expect(create("Refused", "Employee", fixed)).rejects.toThrow(message);
    expect(await t.db.$count(accounts)).toBe(before);
  });

  test("a login that cannot be created undoes the user", async () => {
    failLogin = new EmailInUseError();
    await expect(create("Ghost", "Employee")).rejects.toThrow(UserError);
    failLogin = null;
    expect(await accountOf("ghost@acme.test")).toBeUndefined();
    expect((await asAdmin(({ tx }) => people.listPeople(tx))).some((p) => p.fullName === "Ghost")).toBe(false);
  });

  test("department, designation, base pay and a role are required", () => {
    const valid = newUser("Valid", "Employee");
    expect(people.newUserSchema.safeParse(valid).success).toBe(true);
    for (const broken of [
      { departmentId: "" },
      { designationId: "" },
      { roleIds: [] },
      { salary: { basePay: "", components: [] } },
      { salary: { basePay: "0", components: [] } },
    ]) {
      expect(people.newUserSchema.safeParse({ ...valid, ...broken }).success).toBe(false);
    }
  });
});

describe("nobody can gain access they do not have", () => {
  let hr: string;
  beforeAll(async () => {
    hr = await create("Hari", "HR");
  });

  test("HR can create an Employee but not an Org Admin or Payroll user", async () => {
    await as(hr, (ctx) => people.createUser(ctx, fake, newUser("Ok", "Employee")));
    for (const role of [ORG_ADMIN_ROLE, "Payroll"]) {
      await expect(
        as(hr, (ctx) => people.createUser(ctx, fake, newUser("Bad", role))),
      ).rejects.toThrow(PermissionError);
    }
  });

  test("HR cannot promote themselves", async () => {
    await expect(
      as(hr, (ctx) => people.setRoles(ctx, hr, [ids.HR, ids[ORG_ADMIN_ROLE]])),
    ).rejects.toThrow(PermissionError);
  });

  test("HR cannot reset, edit, deactivate or demote an Org Admin", async () => {
    const profile = newUser("Taken", "Employee");
    const attempts: ((ctx: OrgContext) => Promise<unknown>)[] = [
      (ctx: OrgContext) => people.resetUserPassword(ctx, fake, adminId),
      (ctx: OrgContext) => people.editUser(ctx, adminId, profile),
      (ctx: OrgContext) => people.setUserStatus(ctx, adminId, "deactivated"),
      (ctx: OrgContext) => people.setRoles(ctx, adminId, [ids.Employee]),
    ];
    for (const attempt of attempts) {
      await expect(as(hr, attempt)).rejects.toThrow(PermissionError);
    }
  });

  test("a role can only gain or lose permissions its editor holds", async () => {
    const make = (permissions: Permission[]) => ({ name: "Helper", description: "", permissions });
    await expect(as(hr, (ctx) => saveRole(ctx, null, make(["payroll.approve"])))).rejects.toThrow(
      PermissionError,
    );
    const id = await asAdmin((ctx) => saveRole(ctx, null, make(["payroll.approve", "users.view"])));
    await expect(as(hr, (ctx) => saveRole(ctx, id, make(["users.view"])))).rejects.toThrow(
      PermissionError,
    );
    await as(hr, (ctx) => saveRole(ctx, id, make(["payroll.approve"])));
    expect((await asAdmin(({ tx }) => getRole(tx, id)))?.permissions).toEqual(["payroll.approve"]);
  });

  test("the Org Admin role is locked", async () => {
    await expect(
      asAdmin((ctx) =>
        saveRole(ctx, ids[ORG_ADMIN_ROLE], { name: "X x", description: "", permissions: [] }),
      ),
    ).rejects.toThrow("locked");
  });
});

describe("the last Org Admin", () => {
  test("cannot be removed, until there is another one", async () => {
    const demote = () => asAdmin((ctx) => people.setRoles(ctx, adminId, [ids.Employee]));
    await expect(demote()).rejects.toThrow("at least one active Org Admin");
    await expect(
      asAdmin((ctx) => people.setUserStatus(ctx, adminId, "deactivated")),
    ).rejects.toThrow("cannot deactivate yourself");

    const second = await create("Second", ORG_ADMIN_ROLE);
    await as(second, (ctx) => people.setUserStatus(ctx, adminId, "deactivated"));
    await expect(
      as(second, (ctx) => people.setRoles(ctx, second, [ids.Employee])),
    ).rejects.toThrow("at least one active Org Admin");
    await as(second, (ctx) => people.setUserStatus(ctx, adminId, "active"));
  });

  test("two admins removing each other at once leaves one", async () => {
    const other = await create("Other", ORG_ADMIN_ROLE);
    const second = (await asAdmin(({ tx }) => people.listPeople(tx))).find((p) => p.fullName === "Second")!.id;
    await asAdmin((ctx) => people.setRoles(ctx, second, [ids.Employee]));
    const results = await Promise.allSettled([
      as(adminId, (ctx) => people.setRoles(ctx, other, [ids.Employee])),
      as(other, (ctx) => people.setRoles(ctx, adminId, [ids.Employee]), t.otherDb),
    ]);
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
  });
});

describe("status and passwords", () => {
  test("deactivating blocks the login at once, and reset issues a new password", async () => {
    const id = await create("Lee", "Employee");
    const { authUserId } = await accountOf("lee@acme.test");
    const old = logins.get(authUserId);
    await t.db.update(accounts).set({ mustChangePassword: false }).where(eq(accounts.authUserId, authUserId));

    await asAdmin((ctx) => people.setUserStatus(ctx, id, "deactivated"));
    expect(await resolveActor(t.db, authUserId)).toMatchObject({ reason: "account_deactivated" });
    await asAdmin((ctx) => people.setUserStatus(ctx, id, "active"));

    const login = await asAdmin((ctx) => people.resetUserPassword(ctx, fake, id));
    expect(login.password).not.toBe(old);
    expect(logins.get(authUserId)).toBe(login.password);
    expect(await resolveActor(t.db, authUserId)).toMatchObject({ kind: "password_change" });
  });
});

describe("groups", () => {
  test("one group each, and nobody can end up managing their own manager", async () => {
    const lead = await create("Lead", "Employee");
    const head = await create("Head", "Employee");
    const dev = await create("Devi", "Employee");
    await asAdmin(async (ctx) => {
      await saveGroup(ctx, null, { name: "Team", kind: "employee", managerId: lead, isActive: true });
      await saveGroup(ctx, null, { name: "Leads", kind: "manager", managerId: head, isActive: true });
    });
    const all = await asAdmin(({ tx }) => listGroups(tx));
    const team = all.find((g) => g.name === "Team")!.id;
    const leads = all.find((g) => g.name === "Leads")!.id;
    const move = (person: string, name: string, groupId: string) =>
      asAdmin((ctx) => people.editUser(ctx, person, newUser(name, "Employee", { groupId })));

    await move(dev, "Devi", team);
    await move(lead, "Lead", leads);
    await expect(move(lead, "Lead", team)).rejects.toThrow("cannot be a member of the group they manage");
    await expect(move(head, "Head", team)).rejects.toThrow("each other's manager");
    await expect(
      asAdmin((ctx) => saveGroup(ctx, leads, { name: "Leads", kind: "manager", managerId: dev, isActive: true })),
    ).rejects.toThrow("each other's manager");
    await expect(
      asAdmin((ctx) => saveGroup(ctx, team, { name: "Team", kind: "employee", managerId: lead, isActive: false })),
    ).rejects.toThrow("Move this group's members");

    await move(dev, "Devi", leads);
    const counts = await asAdmin(({ tx }) => listGroups(tx));
    expect(Object.fromEntries(counts.map((g) => [g.name, g.members]))).toEqual({ Team: 0, Leads: 2 });
  });
});

describe("salaries and history", () => {
  test("a raise leaves earlier salaries unchanged, and cannot be backdated", async () => {
    const id = await create("Rae", "Employee");
    const [before] = await asAdmin(({ tx }) => listSalaries(tx, id));
    await asAdmin((ctx) => addSalary(ctx, id, "2026-07-01", { basePay: "50000.50", components: [] }));
    const after = await asAdmin(({ tx }) => listSalaries(tx, id));
    expect(after.map((s) => s.basePay)).toEqual(["50000.50", "40000.00"]);
    expect(after[1]).toEqual(before);
    for (const date of ["2026-07-01", "2026-02-01"]) {
      await expect(
        asAdmin((ctx) => addSalary(ctx, id, date, { basePay: "1", components: [] })),
      ).rejects.toThrow("after 2026-07-01");
    }
  });

  test("editing a component's default does not change anyone's salary", async () => {
    const id = await create("Stay", "Employee");
    await asAdmin((ctx) => editComponent(ctx, ids.housing, { name: "Housing", defaultValue: "10", isActive: false }));
    expect((await asAdmin(({ tx }) => listSalaries(tx, id)))[0].components[0].value).toBe("40.00");
    await expect(create("Late", "Employee")).rejects.toThrow("no longer available");
  });

  test("the audit log records changes without amounts, and cannot be rewritten", async () => {
    const rows = await asAdmin(({ tx }) => tx.select().from(auditLog));
    const actions = new Set(rows.map((r) => r.action));
    for (const a of ["user.created", "salary.changed", "user.roles_changed", "role.created", "user.password_reset"]) {
      expect(actions).toContain(a);
    }
    expect(JSON.stringify(rows)).not.toMatch(/40000|50000/);
    for (const query of [sql`update audit_log set action = 'x'`, sql`delete from audit_log`]) {
      const error = await asAdmin(({ tx }) => tx.execute(query)).catch((e) => e);
      expect(error.cause?.code).toBe("42501");
    }
  });
});
