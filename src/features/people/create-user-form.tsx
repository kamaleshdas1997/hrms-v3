"use client";

import Link from "next/link";
import { useState } from "react";

import { ActionForm } from "@/components/action-form";
import { Field } from "@/components/field";
import { OneTimeLogin } from "@/components/one-time-login";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { createUserAction } from "./actions";
import {
  type ComponentOption,
  type Option,
  ProfileFields,
  type ProfileOptions,
  RoleFields,
  SalaryFields,
} from "./fields";

type Props = {
  domain: string;
  options: ProfileOptions;
  roles: Option[];
  components: ComponentOption[];
};

export function CreateUserForm({ domain, options, roles, components }: Props) {
  const [login, setLogin] = useState<{ email: string; password: string } | null>(null);
  if (login) {
    return (
      <div className="grid gap-4 justify-items-start">
        <p role="status">The user is ready.</p>
        <OneTimeLogin {...login} />
        <div className="flex gap-3">
          <Button variant="outline" onClick={() => setLogin(null)}>
            Create another
          </Button>
          <Button asChild variant="link">
            <Link href="/people">Back to users</Link>
          </Button>
        </div>
      </div>
    );
  }
  return (
    <ActionForm
      action={createUserAction}
      submit="Create user"
      onDone={setLogin}
      className="grid max-w-3xl gap-8"
    >
      <ProfileFields options={options} />
      <div className="max-w-sm">
        <Field label="Email" hint={`Must end with @${domain}.`}>
          {(p) => <Input {...p} name="email" type="email" placeholder={`name@${domain}`} required />}
        </Field>
      </div>
      <RoleFields roles={roles} />
      <SalaryFields components={components} />
    </ActionForm>
  );
}
