import "server-only";

import { redirect } from "next/navigation";

import type { Permission } from "@/lib/permissions";
import { getActor } from "@/server/auth/actor";
import { db } from "@/server/db/client";
import { type OrgDb, runInOrg } from "@/server/db/run-in-org";
import { type OrgMember, assertPermission, loadMember } from "./permissions";

export type OrgContext = { tx: OrgDb; member: OrgMember; orgName: string };

/**
 * The only way for features to reach org data.
 *
 * Checks the login, that the org and account are active, and the permission, then runs `fn`
 * in a transaction limited to the user's own org. Pass null when any member may do it, such
 * as reading their own profile.
 */
export async function withOrg<T>(
  permission: Permission | null,
  fn: (context: OrgContext) => Promise<T>,
): Promise<T> {
  const actor = await getActor();
  if (!actor) redirect("/login");
  if (actor.kind === "password_change") redirect("/set-password");
  if (actor.kind !== "org") redirect("/no-access");

  return runInOrg(db(), actor.schemaName, async (tx) => {
    const member = await loadMember(tx, actor.accountId);
    if (!member) redirect("/no-access");
    if (permission) assertPermission(member, permission);
    return fn({ tx, member, orgName: actor.orgName });
  });
}
