"use client";

import { useState } from "react";

import { Button } from "@/components/ui/button";

/** Shows a one-time password. It lives only in this page's memory, so leaving loses it. */
export function OneTimeLogin({ email, password }: { email: string; password: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <section className="grid max-w-md gap-3 rounded-lg border p-4" aria-label="One-time login">
      <dl className="grid gap-2 text-sm">
        <div>
          <dt className="text-muted-foreground">Login</dt>
          <dd className="font-medium">{email}</dd>
        </div>
        <div>
          <dt className="text-muted-foreground">One-time password</dt>
          <dd className="font-mono text-base" data-testid="one-time-password">
            {password}
          </dd>
        </div>
      </dl>
      <p className="text-sm text-muted-foreground">
        Copy it now. It is shown only once, expires after 72 hours, and must be changed at first
        login.
      </p>
      <Button
        type="button"
        variant="outline"
        className="justify-self-start"
        onClick={async () => {
          await navigator.clipboard.writeText(password);
          setCopied(true);
        }}
      >
        {copied ? "Copied" : "Copy password"}
      </Button>
    </section>
  );
}
