import { eq } from "drizzle-orm";
import { afterAll, beforeAll, beforeEach, expect, test } from "vitest";

import { accounts, platformAuditLog } from "@/db/platform/schema";
import { ALL_PERMISSIONS } from "@/lib/permissions";
import type { LoginAdmin } from "@/server/auth/login-admin";
import { resolveActor } from "@/server/auth/resolve-actor";
import { runInOrg } from "@/server/db/run-in-org";
import { loadMember } from "@/server/org/permissions";
import { getOrg, listOrgs, resetOrgAdmin, setOrgStatus } from "@/server/platform/org-admin";
import { onboardOrg } from "@/server/provisioning/onboard-org";
import { loadOrgMigrations } from "@/server/provisioning/org-migrations";
import { createTestDatabase } from "./test-database";

const actor = crypto.randomUUID();
const logins = new Map<string, { email: string; password: string }>();
let failCreate = false;
const fake: LoginAdmin = {
  async create({ id, ...login }) {
    if (failCreate) throw new Error("auth is down");
    logins.set(id, login);
  },
  async setPassword(id, password) {
    logins.get(id)!.password = password;
  },
  async remove(id) {
    logins.delete(id);
  },
};

let t: Awaited<ReturnType<typeof createTestDatabase>>;
let deps: Parameters<typeof onboardOrg>[0];
beforeAll(async () => {
  t = await createTestDatabase();
  deps = { admin: t.admin, logins: fake, migrations: await loadOrgMigrations() };
});
afterAll(() => t?.drop());
beforeEach(() => {
  failCreate = false;
});

const input = (domain: string) => ({ name: "Acme", contactEmail: "boss@mail.test", domain });
const accountFor = async (email: string) =>
  (await t.db.select().from(accounts).where(eq(accounts.email, email)))[0];

test("creates the org, an admin with every permission, and one login", async () => {
  const { orgId, login } = await onboardOrg(deps, input(" Acme.TEST "), actor);
  expect(login.email).toBe("admin@acme.test");
  const account = await accountFor(login.email);
  expect(logins.get(account.authUserId)).toEqual(login);

  expect(await resolveActor(t.db, account.authUserId)).toMatchObject({ kind: "password_change" });
  await t.db.update(accounts).set({ mustChangePassword: false }).where(eq(accounts.id, account.id));
  const resolved = await resolveActor(t.db, account.authUserId);
  if (resolved.kind !== "org") throw new Error("expected an org member");
  const member = await runInOrg(t.db, resolved.org.schemaName, (tx) => loadMember(tx, resolved.accountId));
  expect(member?.permissions.size).toBe(ALL_PERMISSIONS.length);
  expect((await listOrgs(t.db)).find((o) => o.id === orgId)).toMatchObject({ logins: 1 });
});

test("the one-time password is not stored in any table", async () => {
  const { orgId, login } = await onboardOrg(deps, input("secret.test"), actor);
  const again = await resetOrgAdmin(t.db, fake, orgId, actor);
  const tables = await t.admin<{ s: string; n: string }[]>`
    select schemaname as s, tablename as n from pg_tables
    where schemaname = 'platform' or schemaname like 'org\\_%'`;
  expect(tables.length).toBeGreaterThan(5);
  for (const { s, n } of tables) {
    const dump = JSON.stringify(await t.admin`select * from ${t.admin(s)}.${t.admin(n)}`);
    expect(dump).not.toContain(login.password);
    expect(dump).not.toContain(again!.password);
  }
});

test("leaves nothing behind when the login cannot be created", async () => {
  failCreate = true;
  const before = [(await listOrgs(t.db)).length, logins.size];
  await expect(onboardOrg(deps, input("down.test"), actor)).rejects.toThrow("auth is down");
  expect([(await listOrgs(t.db)).length, logins.size]).toEqual(before);
  expect(await accountFor("admin@down.test")).toBeUndefined();
});

test("a duplicate domain creates no second login", async () => {
  const before = logins.size;
  await expect(onboardOrg(deps, input("acme.test"), actor)).rejects.toMatchObject({
    constraint_name: "organizations_domain_unique",
  });
  expect(logins.size).toBe(before);
});

test("an expired one-time password is refused", async () => {
  const { login } = await onboardOrg(deps, input("late.test"), actor);
  const account = await accountFor(login.email);
  await t.db
    .update(accounts)
    .set({ tempPasswordExpiresAt: new Date(Date.now() - 1000) })
    .where(eq(accounts.id, account.id));
  expect(await resolveActor(t.db, account.authUserId)).toEqual({
    kind: "blocked",
    reason: "password_expired",
  });
});

test("reset replaces the password, forces a change and is logged", async () => {
  const { orgId, login } = await onboardOrg(deps, input("reset.test"), actor);
  const account = await accountFor(login.email);
  await t.db.update(accounts).set({ mustChangePassword: false }).where(eq(accounts.id, account.id));

  const next = await resetOrgAdmin(t.db, fake, orgId, actor);
  expect(next!.password).not.toBe(login.password);
  expect(logins.get(account.authUserId)!.password).toBe(next!.password);
  expect(await resolveActor(t.db, account.authUserId)).toMatchObject({ kind: "password_change" });

  await setOrgStatus(t.db, orgId, "suspended", actor);
  await setOrgStatus(t.db, orgId, "suspended", actor);
  expect(await resolveActor(t.db, account.authUserId)).toMatchObject({ reason: "org_suspended" });
  await setOrgStatus(t.db, orgId, "active", actor);

  expect((await getOrg(t.db, orgId))!.log.map((l) => l.action).sort()).toEqual([
    "org.admin_password_reset",
    "org.created",
    "org.reactivated",
    "org.suspended",
  ]);
  const log = await t.db.select().from(platformAuditLog);
  expect(log.every((l) => l.actorAuthUserId === actor)).toBe(true);
});
