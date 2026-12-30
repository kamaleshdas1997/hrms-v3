import "server-only";

import { redirect, unstable_rethrow } from "next/navigation";

import type { Permission } from "@/lib/permissions";
import { getActor } from "@/server/auth/actor";
import { db } from "@/server/db/client";
import { runInOrg } from "@/server/db/run-in-org";
import { type ActionResult, type OrgContext, UserError } from "./context";
import { PermissionError, assertPermission, loadMember } from "./permissions";

type Needs = Permission | Permission[] | null;

/**
 * The only way for features to reach org data.
 *
 * Checks the login, that the org and account are active, and the permission, then runs `fn`
 * in a transaction limited to the user's own org. Pass null when any member may do it, such
 * as reading their own profile.
 */
export async function withOrg<T>(needs: Needs, fn: (ctx: OrgContext) => Promise<T>): Promise<T> {
  const actor = await getActor();
  if (!actor) redirect("/login");
  if (actor.kind === "password_change") redirect("/set-password");
  if (actor.kind !== "org") redirect("/no-access");

  return runInOrg(db(), actor.org.schemaName, async (tx) => {
    const member = await loadMember(tx, actor.accountId);
    if (!member) redirect("/no-access");
    assertPermission(member, ...(needs ? [needs].flat() : []));
    return fn({ tx, member, org: actor.org });
  });
}

/** withOrg() for pages: a missing permission leads to the "no access" page. */
export async function pageWithOrg<T>(needs: Needs, fn: (ctx: OrgContext) => Promise<T>) {
  try {
    return await withOrg(needs, fn);
  } catch (error) {
    if (error instanceof PermissionError) redirect("/no-access");
    throw error;
  }
}

/** withOrg() for form actions: problems the user can fix come back as a message. */
export async function orgAction<T>(
  needs: Needs,
  fn: (ctx: OrgContext) => Promise<T>,
): Promise<ActionResult<T>> {
  try {
    return { ok: true, data: await withOrg(needs, fn) };
  } catch (error) {
    unstable_rethrow(error);
    if (error instanceof UserError) return { ok: false, error: error.message };
    if (error instanceof PermissionError) {
      return { ok: false, error: "You do not have permission to do this." };
    }
    const cause = (error as { cause?: { code?: string } }).cause;
    if (cause?.code === "23505") return { ok: false, error: "That name is already in use." };
    console.error("Action failed", error);
    return { ok: false, error: "Something went wrong. Nothing was saved." };
  }
}
