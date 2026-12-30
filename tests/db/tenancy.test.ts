import { sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, test } from "vitest";

import { departments, employeeRoles, employees, roles } from "@/db/org/schema";
import { accounts, organizations, superAdmins } from "@/db/platform/schema";
import { ALL_PERMISSIONS, DEFAULT_ROLES, ORG_ADMIN_ROLE } from "@/lib/permissions";
import { resolveActor } from "@/server/auth/resolve-actor";
import { runInOrg } from "@/server/db/run-in-org";
import { PermissionError, assertPermission, loadMember } from "@/server/org/permissions";
import {
  type OrgMigration,
  loadOrgMigrations,
  migrateAllOrgs,
} from "@/server/provisioning/org-migrations";
import { type ProvisionedOrg, provisionOrg } from "@/server/provisioning/provision-org";
import { createTestDatabase } from "./test-database";

let t: Awaited<ReturnType<typeof createTestDatabase>>;
let migrations: OrgMigration[];
let a: ProvisionedOrg;
let b: ProvisionedOrg;

const org = (n: string) => ({ name: `Org ${n}`, contactEmail: `x@${n}.test`, domain: `${n}.test` });

/** Drizzle wraps database errors, so read the Postgres code from the cause. */
async function pgCode(run: Promise<unknown>) {
  try {
    await run;
  } catch (error) {
    const e = error as { code?: string; cause?: { code?: string } };
    return e.cause?.code ?? e.code;
  }
  return "no error";
}
const PERMISSION_DENIED = "42501";
const NO_SUCH_TABLE = "42P01";

beforeAll(async () => {
  t = await createTestDatabase();
  migrations = await loadOrgMigrations();
  a = await provisionOrg(t.admin, org("alpha"), migrations);
  b = await provisionOrg(t.admin, org("beta"), migrations);
  await runInOrg(t.db, a.schemaName, (tx) => tx.insert(departments).values({ name: "Alpha only" }));
  await runInOrg(t.db, b.schemaName, (tx) => tx.insert(departments).values({ name: "Beta only" }));
});
afterAll(() => t?.drop());

describe("isolation", () => {
  test("each org sees only its own rows", async () => {
    const read = (o: ProvisionedOrg) =>
      runInOrg(t.db, o.schemaName, (tx) => tx.select({ name: departments.name }).from(departments));
    expect(await read(a)).toEqual([{ name: "Alpha only" }]);
    expect(await read(b)).toEqual([{ name: "Beta only" }]);
  });

  test("both orgs have identical tables", async () => {
    const columns = (o: ProvisionedOrg) => t.admin`
      select table_name, column_name, data_type, is_nullable from information_schema.columns
      where table_schema = ${o.schemaName} order by 1, 2`;
    const first = await columns(a);
    expect(first.length).toBeGreaterThan(20);
    expect([...first]).toEqual([...(await columns(b))]);
  });

  test("foreign keys stay inside the org", async () => {
    const rows = await t.admin`
      select conrelid::regclass::text as source from pg_constraint
      where contype = 'f' and connamespace = ${a.schemaName}::regnamespace
        and confrelid not in (select oid from pg_class where relnamespace = ${a.schemaName}::regnamespace)`;
    expect(rows).toHaveLength(0);
  });

  test("org A cannot read or write org B, even by naming its schema", async () => {
    const table = sql`${sql.identifier(b.schemaName)}.departments`;
    const as = (query: ReturnType<typeof sql>) => runInOrg(t.db, a.schemaName, (tx) => tx.execute(query));
    expect(await pgCode(as(sql`select * from ${table}`))).toBe(PERMISSION_DENIED);
    expect(await pgCode(as(sql`insert into ${table} (name) values ('x')`))).toBe(PERMISSION_DENIED);
  });

  test("an org cannot read platform tables or edit its migration record", async () => {
    const as = (query: ReturnType<typeof sql>) => runInOrg(t.db, a.schemaName, (tx) => tx.execute(query));
    expect(await pgCode(as(sql`select * from platform.accounts`))).toBe(PERMISSION_DENIED);
    expect(await pgCode(as(sql`delete from _migrations`))).toBe(PERMISSION_DENIED);
  });

  test("a query with no org set fails, also right after an org transaction", async () => {
    await runInOrg(t.db, a.schemaName, (tx) => tx.select().from(departments));
    expect(await pgCode(t.db.select().from(departments).execute())).toBe(NO_SUCH_TABLE);
    const direct = sql`select * from ${sql.identifier(a.schemaName)}.departments`;
    expect(await pgCode(t.db.execute(direct))).toBe(PERMISSION_DENIED);
  });

  test("the org setting ends when a transaction fails", async () => {
    await expect(
      runInOrg(t.db, a.schemaName, async () => {
        throw new Error("boom");
      }),
    ).rejects.toThrow("boom");
    expect(await pgCode(t.db.select().from(departments).execute())).toBe(NO_SUCH_TABLE);
  });

  test("a bad schema name is refused before reaching the database", () => {
    expect(() => runInOrg(t.db, "platform", async () => 1)).toThrow("Invalid org schema name");
    expect(() => runInOrg(t.db, 'org_x"; drop', async () => 1)).toThrow("Invalid org schema name");
  });

  test("the app login cannot create super admins or change the audit log", async () => {
    const authUserId = crypto.randomUUID();
    const insert = t.db.insert(superAdmins).values({ authUserId, email: "me@evil.test" });
    expect(await pgCode(insert.execute())).toBe(PERMISSION_DENIED);
    expect(await pgCode(t.db.execute(sql`update platform.audit_log set action = 'x'`))).toBe(
      PERMISSION_DENIED,
    );
  });
});

describe("provisioning", () => {
  test("seeds the default roles, with a locked Org Admin", async () => {
    const rows = await runInOrg(t.db, a.schemaName, (tx) => tx.select().from(roles));
    expect(rows.map((r) => r.name).sort()).toEqual(DEFAULT_ROLES.map((r) => r.name).sort());
    expect(rows.filter((r) => r.isLocked).map((r) => r.name)).toEqual([ORG_ADMIN_ROLE]);
  });

  test("refuses a domain already in use, in any letter case", async () => {
    const run = provisionOrg(t.admin, { ...org("alpha"), domain: "ALPHA.test" }, migrations);
    expect(await pgCode(run)).toBe("23505");
  });

  test("a failure partway leaves no org, schema or role behind", async () => {
    const count = async () => {
      const [row] = await t.admin`select
        (select count(*)::int from platform.organizations) as orgs,
        (select count(*)::int from pg_namespace where nspname like 'org\\_%') as schemas,
        (select count(*)::int from pg_roles where rolname like 'org\\_%') as roles`;
      return row;
    };
    const before = await count();
    await expect(
      provisionOrg(t.admin, org("gamma"), migrations, async () => {
        throw new Error("login creation failed");
      }),
    ).rejects.toThrow("login creation failed");
    expect(await count()).toEqual(before);
  });
});

describe("migrations across orgs", () => {
  const step = (tag: string, ...statements: string[]): OrgMigration => ({ tag, hash: tag, statements });

  test("one failing org is left unchanged, and a rerun finishes the job", async () => {
    // Org B already has a table with this name, so the second statement fails there.
    await t.admin.unsafe(`create table ${b.schemaName}.extra (id int)`);
    const next = [
      ...migrations,
      step("0001_test", "alter table departments add column code text", "create table extra (id int)"),
    ];
    const first = await migrateAllOrgs(t.admin, next);
    expect(first.find((r) => r.schemaName === a.schemaName)).toMatchObject({ applied: ["0001_test"] });
    expect(first.find((r) => r.schemaName === b.schemaName)?.error).toBeDefined();

    const hasCode = async (o: ProvisionedOrg) =>
      (
        await t.admin`select 1 from information_schema.columns
        where table_schema = ${o.schemaName} and table_name = 'departments' and column_name = 'code'`
      ).length === 1;
    expect(await hasCode(a)).toBe(true);
    expect(await hasCode(b)).toBe(false);

    await t.admin.unsafe(`drop table ${b.schemaName}.extra`);
    const second = await migrateAllOrgs(t.admin, next);
    expect(second.every((r) => !r.error)).toBe(true);
    expect(second.find((r) => r.schemaName === a.schemaName)?.applied).toEqual([]);
    expect(await hasCode(b)).toBe(true);

    // The new table is usable by the app straight away.
    await runInOrg(t.db, b.schemaName, (tx) => tx.execute(sql`insert into extra values (1)`));
  });

  test("an edited migration is refused", async () => {
    const edited = migrations.map((m) => ({ ...m, hash: "changed" }));
    const results = await migrateAllOrgs(t.admin, edited);
    expect(results.every((r) => String(r.error).includes("was edited"))).toBe(true);
  });
});

describe("who can enter", () => {
  async function addAccount(o: ProvisionedOrg, email: string) {
    const authUserId = crypto.randomUUID();
    const [account] = await t.db
      .insert(accounts)
      .values({ authUserId, orgId: o.id, email, mustChangePassword: false })
      .returning({ id: accounts.id });
    return { authUserId, accountId: account.id };
  }

  test("status changes apply on the next request", async () => {
    const { authUserId } = await addAccount(a, "one@alpha.test");
    expect(await resolveActor(t.db, authUserId)).toMatchObject({ kind: "org", org: { schemaName: a.schemaName } });

    await t.db.update(organizations).set({ status: "suspended" }).where(sql`id = ${a.id}`);
    expect(await resolveActor(t.db, authUserId)).toEqual({ kind: "blocked", reason: "org_suspended" });
    await t.db.update(organizations).set({ status: "active" }).where(sql`id = ${a.id}`);

    await t.db.update(accounts).set({ status: "deactivated" }).where(sql`auth_user_id = ${authUserId}`);
    expect(await resolveActor(t.db, authUserId)).toMatchObject({ reason: "account_deactivated" });
    expect(await resolveActor(t.db, crypto.randomUUID())).toMatchObject({ reason: "no_account" });
  });

  test("a super admin is not an org member", async () => {
    const authUserId = crypto.randomUUID();
    await t.admin`insert into platform.super_admins (auth_user_id, email) values (${authUserId}, 'owner@hrms.test')`;
    expect(await resolveActor(t.db, authUserId)).toMatchObject({ kind: "super_admin" });
  });

  test("permissions come from the member's roles", async () => {
    const { accountId } = await addAccount(a, "two@alpha.test");
    await runInOrg(t.db, a.schemaName, async (tx) => {
      const [employee] = await tx
        .insert(employees)
        .values({ accountId, fullName: "Two", email: "two@alpha.test" })
        .returning();
      const allRoles = await tx.select().from(roles);
      const give = (name: string) =>
        tx.insert(employeeRoles).values({
          employeeId: employee.id,
          roleId: allRoles.find((r) => r.name === name)!.id,
        });

      expect((await loadMember(tx, accountId))?.permissions.size).toBe(0);
      await give("Employee");
      const member = (await loadMember(tx, accountId))!;
      expect([...member.permissions]).toEqual(["leave.apply"]);
      expect(() => assertPermission(member, "salary.view")).toThrow(PermissionError);
      await give(ORG_ADMIN_ROLE);
      expect((await loadMember(tx, accountId))?.permissions.size).toBe(ALL_PERMISSIONS.length);

      await tx.update(employees).set({ status: "deactivated" });
      expect(await loadMember(tx, accountId)).toBeNull();
    });
  });
});
