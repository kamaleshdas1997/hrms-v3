"use server";

import { redirect } from "next/navigation";
import { z } from "zod";

import { getActor } from "@/server/auth/actor";
import { finishPasswordChange } from "@/server/auth/password";
import { createSupabaseServerClient } from "@/server/auth/supabase";

const loginSchema = z.object({
  email: z.string().trim().toLowerCase().pipe(z.email()),
  password: z.string().min(1),
});

export type LoginState = { error?: string; email?: string };

export async function login(_state: LoginState, formData: FormData): Promise<LoginState> {
  const email = String(formData.get("email") ?? "");
  const input = loginSchema.safeParse({ email, password: formData.get("password") });
  if (!input.success) return { error: "Enter your email and password.", email };

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.auth.signInWithPassword(input.data);
  if (error) {
    // Do not reveal whether the email exists.
    const wrong = error.code === "invalid_credentials";
    return {
      error: wrong
        ? "Email or password is incorrect."
        : "Could not log in right now. Try again in a minute.",
      email,
    };
  }
  const actor = await getActor();
  if (actor?.kind === "blocked" && actor.reason === "password_expired") {
    await supabase.auth.signOut({ scope: "local" });
    return { error: "This one-time password has expired. Ask for a new one.", email };
  }
  redirect("/");
}

export type PasswordState = { error?: string };

const newPasswordSchema = z
  .object({
    password: z.string().min(10, { error: "Use at least 10 characters." }).max(72),
    confirm: z.string(),
  })
  .refine((v) => v.password === v.confirm, { error: "The two passwords do not match." });

export async function setPassword(
  _state: PasswordState,
  formData: FormData,
): Promise<PasswordState> {
  const actor = await getActor();
  if (actor?.kind !== "password_change") redirect("/");

  const input = newPasswordSchema.safeParse({
    password: formData.get("password"),
    confirm: formData.get("confirm"),
  });
  if (!input.success) return { error: input.error.issues[0].message };

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.auth.updateUser({ password: input.data.password });
  if (error) {
    if (error.code === "same_password") {
      return { error: "Choose a password different from the current one." };
    }
    if (error.code === "weak_password") return { error: "Choose a stronger password." };
    return { error: "Could not save the password. Log in again and retry." };
  }
  await finishPasswordChange(actor.authUserId);
  redirect("/");
}

export type EnrollState = { error?: string; factorId?: string; qrCode?: string; secret?: string };

/** Starts two-factor setup. Supabase refuses this if a working factor already exists. */
export async function startTwoFactor(): Promise<EnrollState> {
  const actor = await getActor();
  if (actor?.kind !== "super_admin") redirect("/");

  const supabase = await createSupabaseServerClient();
  const { data: factors } = await supabase.auth.mfa.listFactors();
  for (const factor of factors?.all ?? []) {
    if (factor.status === "unverified") await supabase.auth.mfa.unenroll({ factorId: factor.id });
  }
  const { data, error } = await supabase.auth.mfa.enroll({ factorType: "totp", issuer: "HRMS" });
  if (error) return { error: "Could not start two-factor setup. Reload and try again." };
  return { factorId: data.id, qrCode: data.totp.qr_code, secret: data.totp.secret };
}

export type VerifyState = { error?: string };

export async function verifyTwoFactor(
  _state: VerifyState,
  formData: FormData,
): Promise<VerifyState> {
  const input = z
    .object({ factorId: z.uuid(), code: z.string().trim().regex(/^\d{6}$/) })
    .safeParse({ factorId: formData.get("factorId"), code: formData.get("code") });
  if (!input.success) return { error: "Enter the 6-digit code from your app." };

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.auth.mfa.challengeAndVerify(input.data);
  if (error) return { error: "That code did not work. Try the newest one." };
  redirect("/admin");
}

export async function logout() {
  const supabase = await createSupabaseServerClient();
  await supabase.auth.signOut({ scope: "local" });
  redirect("/login");
}
