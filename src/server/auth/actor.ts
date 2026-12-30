import "server-only";

import { redirect } from "next/navigation";
import { cache } from "react";

import { db } from "@/server/db/client";
import { resolveActor } from "./resolve-actor";
import { createSupabaseServerClient } from "./supabase";
import { isSessionOlderThan } from "./temp-password";

const getClaims = cache(async () => {
  const supabase = await createSupabaseServerClient();
  // getClaims() verifies the token. getSession() does not, so never use it here.
  const { data } = await supabase.auth.getClaims();
  return data?.claims ?? null;
});

/** The logged-in user, or null. Cached for one page render. */
export const getActor = cache(async () => {
  const claims = await getClaims();
  if (!claims) return null;
  const actor = await resolveActor(db(), claims.sub);
  if (actor.kind === "password_change") {
    const amr = claims.amr as { method: string; timestamp: number }[] | undefined;
    if (isSessionOlderThan(actor.tempPasswordIssuedAt, amr)) return null;
  }
  return actor;
});

/** Allows only a super admin who has passed two-factor login in this session. */
export async function requireSuperAdmin() {
  const actor = await getActor();
  if (!actor) redirect("/login");
  if (actor.kind !== "super_admin") redirect("/no-access");
  if ((await getClaims())?.aal !== "aal2") redirect("/two-factor");
  return actor;
}
