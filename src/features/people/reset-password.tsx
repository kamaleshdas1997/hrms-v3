"use client";

import { useState } from "react";

import { ActionForm } from "@/components/action-form";
import { OneTimeLogin } from "@/components/one-time-login";
import { resetPasswordAction } from "./actions";

export function ResetPassword({ id }: { id: string }) {
  const [login, setLogin] = useState<{ email: string; password: string } | null>(null);
  if (login) return <OneTimeLogin {...login} />;
  return (
    <ActionForm
      action={() => resetPasswordAction(id)}
      submit="Reset password"
      variant="outline"
      confirm="Replace this user's password? The current one stops working."
      onDone={setLogin}
    />
  );
}
