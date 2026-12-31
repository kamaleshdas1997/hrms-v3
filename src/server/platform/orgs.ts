import "server-only";

import { requireSuperAdmin } from "@/server/auth/actor";
import { EmailInUseError, supabaseLoginAdmin } from "@/server/auth/login-admin";
import { db } from "@/server/db/client";
import { connectAdmin } from "@/server/db/connection";
import { env } from "@/server/env";
import { onboardOrg } from "@/server/provisioning/onboard-org";
import { loadOrgMigrations } from "@/server/provisioning/org-migrations";
import { type NewOrg, newOrgSchema } from "@/server/provisioning/provision-org";
import * as orgs from "./org-admin";

const logins = () => supabaseLoginAdmin(env().NEXT_PUBLIC_SUPABASE_URL, env().SUPABASE_SECRET_KEY);

export async function listOrgs() {
  await requireSuperAdmin();
  return orgs.listOrgs(db());
}

export async function getOrg(id: string) {
  await requireSuperAdmin();
  return orgs.getOrg(db(), id);
}

export async function setOrgStatus(id: string, status: "active" | "suspended") {
  const actor = await requireSuperAdmin();
  await orgs.setOrgStatus(db(), id, status, actor.authUserId);
}

export async function resetOrgAdmin(id: string) {
  const actor = await requireSuperAdmin();
  return orgs.resetOrgAdmin(db(), logins(), id, actor.authUserId);
}

export type OnboardResult =
  | { ok: true; orgId: string; login: { email: string; password: string } }
  | { ok: false; field?: keyof NewOrg; error: string };

export async function createOrg(input: NewOrg): Promise<OnboardResult> {
  const actor = await requireSuperAdmin();
  const parsed = newOrgSchema.safeParse(input);
  if (!parsed.success) {
    const [issue] = parsed.error.issues;
    return { ok: false, field: issue.path[0] as keyof NewOrg, error: issue.message };
  }

  const admin = connectAdmin(env().DATABASE_DIRECT_URL);
  try {
    const migrations = await loadOrgMigrations();
    const result = await onboardOrg({ admin, logins: logins(), migrations }, parsed.data, actor.authUserId);
    return { ok: true, ...result };
  } catch (error) {
    if ((error as { constraint_name?: string }).constraint_name === "organizations_domain_unique") {
      return { ok: false, field: "domain", error: "An organisation already uses this domain." };
    }
    if (error instanceof EmailInUseError) {
      return { ok: false, field: "domain", error: `A login for ${error.message} already exists.` };
    }
    console.error("Onboarding failed", error);
    return { ok: false, error: "Could not create the organisation. Nothing was saved." };
  } finally {
    await admin.end();
  }
}
