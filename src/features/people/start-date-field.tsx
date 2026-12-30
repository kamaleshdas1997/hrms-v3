"use client";

import { Field } from "@/components/field";
import { Input } from "@/components/ui/input";

export function StartDateField() {
  return (
    <div className="max-w-xs">
      <Field label="Starts on" hint="Earlier months keep the earlier salary.">
        {(p) => <Input {...p} name="effectiveFrom" type="date" required />}
      </Field>
    </div>
  );
}
