import { redirect } from "next/navigation";

import { getActor } from "@/server/auth/actor";

/** Sends each user to their own area. */
export default async function Home() {
  const actor = await getActor();
  if (!actor) redirect("/login");
  if (actor.kind === "super_admin") redirect("/admin");
  if (actor.kind === "password_change") redirect("/set-password");
  if (actor.kind === "org") redirect("/dashboard");
  redirect("/no-access");
}
