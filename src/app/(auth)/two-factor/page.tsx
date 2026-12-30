import { redirect } from "next/navigation";

import { AuthCard } from "@/features/auth/auth-card";
import { LogoutButton } from "@/features/auth/logout-button";
import { TwoFactorForm } from "@/features/auth/two-factor-form";
import { getActor } from "@/server/auth/actor";
import { createSupabaseServerClient } from "@/server/auth/supabase";

export default async function TwoFactorPage() {
  const actor = await getActor();
  if (actor?.kind !== "super_admin") redirect("/");
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase.auth.mfa.listFactors();
  return (
    <AuthCard title="Two-factor login" description={`Logged in as ${actor.email}`}>
      <TwoFactorForm factorId={data?.totp[0]?.id} />
      <LogoutButton />
    </AuthCard>
  );
}
