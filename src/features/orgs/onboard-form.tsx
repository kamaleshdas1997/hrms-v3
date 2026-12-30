"use client";

import Link from "next/link";
import { useActionState } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { onboardOrg } from "./actions";
import { OneTimeLogin } from "@/components/one-time-login";

const FIELDS = [
  { name: "name", label: "Organisation name", type: "text", hint: "" },
  { name: "contactEmail", label: "Contact email", type: "email", hint: "A mailbox you can reach them on." },
  { name: "domain", label: "Domain", type: "text", hint: "Such as example.com. The admin login will be admin@ this domain." },
] as const;

export function OnboardForm() {
  const [{ values, result }, action, pending] = useActionState(onboardOrg, {});

  if (result?.ok) {
    return (
      <div className="grid gap-4 justify-items-start">
        <p role="status">{values?.name} is ready.</p>
        <OneTimeLogin {...result.login} />
        <Button asChild variant="link" className="px-0">
          <Link href={`/admin/orgs/${result.orgId}`}>Open organisation</Link>
        </Button>
      </div>
    );
  }

  return (
    <form action={action} className="grid max-w-md gap-4">
      {FIELDS.map((f) => {
        const error = result?.field === f.name ? result.error : undefined;
        return (
          <div key={f.name} className="grid gap-2">
            <Label htmlFor={f.name}>{f.label}</Label>
            <Input
              id={f.name}
              name={f.name}
              type={f.type}
              defaultValue={values?.[f.name]}
              aria-invalid={!!error}
              aria-describedby={`${f.name}-note`}
              required
            />
            <p
              id={`${f.name}-note`}
              className={error ? "text-sm text-destructive" : "text-sm text-muted-foreground"}
            >
              {error ?? f.hint}
            </p>
          </div>
        );
      })}
      {result && !result.field && (
        <p role="alert" className="text-sm text-destructive">
          {result.error}
        </p>
      )}
      <Button type="submit" disabled={pending} className="justify-self-start">
        {pending ? "Creating" : "Create organisation"}
      </Button>
    </form>
  );
}
