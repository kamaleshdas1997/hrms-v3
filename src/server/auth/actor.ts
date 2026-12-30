import "server-only";

import { redirect } from "next/navigation";
import { cache } from "react";

import { db } from "@/server/db/client";
import { resolveActor } from "./resolve-actor";
import { createSupabaseServerClient } from "./supabase";

/** The logged-in user, or null. Cached for one page render. */
export const getActor = cache(async () => {
  const supabase = await createSupabaseServerClient();
  // getClaims() verifies the token. getSession() does not, so never use it here.
  const { data } = await supabase.auth.getClaims();
  if (!data) return null;
  return resolveActor(db(), data.claims.sub);
});

export async function requireSuperAdmin() {
  const actor = await getActor();
  if (!actor) redirect("/login");
  if (actor.kind !== "super_admin") redirect("/no-access");
  return actor;
}
