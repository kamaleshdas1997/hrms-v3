import { expect, test } from "vitest";

import { loadOrgMigrations, toOrgSql } from "@/server/provisioning/org-migrations";

test("removes the public schema that Drizzle adds to foreign keys", () => {
  expect(toOrgSql('REFERENCES "public"."roles"("id")')).toBe('REFERENCES "roles"("id")');
});

test("refuses SQL that still names public", () => {
  expect(() => toOrgSql("select * from public.roles")).toThrow("public schema");
});

test("every committed org migration is free of public", async () => {
  const migrations = await loadOrgMigrations();
  expect(migrations.length).toBeGreaterThan(0);
  for (const { statements } of migrations) expect(statements.join("\n")).not.toMatch(/\bpublic\b/);
});
