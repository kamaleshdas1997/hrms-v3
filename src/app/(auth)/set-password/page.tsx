import { redirect } from "next/navigation";

import { AuthCard } from "@/features/auth/auth-card";
import { LogoutButton } from "@/features/auth/logout-button";
import { SetPasswordForm } from "@/features/auth/set-password-form";
import { getActor } from "@/server/auth/actor";

export default async function SetPasswordPage() {
  const actor = await getActor();
  if (actor?.kind !== "password_change") redirect("/");
  return (
    <AuthCard title="Choose your password" description="It replaces your one-time password.">
      <SetPasswordForm />
      <LogoutButton />
    </AuthCard>
  );
}
