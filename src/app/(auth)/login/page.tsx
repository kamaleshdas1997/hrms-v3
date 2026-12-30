import { redirect } from "next/navigation";

import { AuthCard } from "@/features/auth/auth-card";
import { LoginForm } from "@/features/auth/login-form";
import { getActor } from "@/server/auth/actor";

export default async function LoginPage() {
  if (await getActor()) redirect("/");
  return (
    <AuthCard
      title="Log in to HRMS"
      description="Use the email and password from your administrator."
    >
      <LoginForm />
    </AuthCard>
  );
}
