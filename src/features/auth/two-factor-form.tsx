"use client";

import { useActionState } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { startTwoFactor, verifyTwoFactor } from "./actions";

function CodeForm({ factorId }: { factorId: string }) {
  const [state, action, pending] = useActionState(verifyTwoFactor, {});
  return (
    <form action={action} className="grid gap-4">
      <input type="hidden" name="factorId" value={factorId} />
      <div className="grid gap-2">
        <Label htmlFor="code">6-digit code</Label>
        <Input id="code" name="code" inputMode="numeric" autoComplete="one-time-code" maxLength={6} required />
      </div>
      {state.error && (
        <p role="alert" className="text-sm text-destructive">
          {state.error}
        </p>
      )}
      <Button type="submit" disabled={pending}>
        {pending ? "Checking" : "Continue"}
      </Button>
    </form>
  );
}

/** `factorId` is set when the user already has an authenticator app linked. */
export function TwoFactorForm({ factorId }: { factorId?: string }) {
  const [setup, start, pending] = useActionState(startTwoFactor, {});
  if (factorId) return <CodeForm factorId={factorId} />;

  if (!setup.factorId) {
    return (
      <form action={start} className="grid gap-4">
        <p className="text-sm">
          The super admin account needs an authenticator app, such as Google Authenticator or
          1Password.
        </p>
        {setup.error && (
          <p role="alert" className="text-sm text-destructive">
            {setup.error}
          </p>
        )}
        <Button type="submit" disabled={pending}>
          Set up two-factor login
        </Button>
      </form>
    );
  }
  return (
    <div className="grid gap-4">
      <p className="text-sm">Scan this with your authenticator app, then enter the code it shows.</p>
      {/* eslint-disable-next-line @next/next/no-img-element -- a data URL, nothing to optimise */}
      <img src={setup.qrCode} alt="QR code for your authenticator app" className="size-48 bg-white p-2" />
      <p className="text-sm text-muted-foreground">
        Or type this key: <span className="font-mono break-all" data-testid="totp-secret">{setup.secret}</span>
      </p>
      <CodeForm factorId={setup.factorId} />
    </div>
  );
}
