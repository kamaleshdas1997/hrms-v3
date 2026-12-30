"use client";

import { useState } from "react";

import { ActionForm } from "@/components/action-form";
import { Field } from "@/components/field";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { applyAction } from "./actions";

export function ApplyForm({ types }: { types: { id: string; name: string }[] }) {
  const [halfDay, setHalfDay] = useState(false);
  const [start, setStart] = useState("");
  const [end, setEnd] = useState("");
  return (
    <ActionForm
      action={applyAction}
      submit="Apply"
      clear
      onDone={() => {
        setHalfDay(false);
        setStart("");
        setEnd("");
      }}
      className="grid max-w-2xl gap-4 sm:grid-cols-2"
    >
      <Field label="Leave type">
        {(p) => (
          <Select {...p} name="leaveTypeId" required>
            {types.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name}
              </option>
            ))}
          </Select>
        )}
      </Field>
      <label className="flex items-center gap-2 self-end pb-2 text-sm">
        <input
          type="checkbox"
          name="halfDay"
          checked={halfDay}
          onChange={(e) => setHalfDay(e.target.checked)}
          className="size-4 accent-primary"
        />
        Half day
      </label>
      <Field label={halfDay ? "Date" : "First day"}>
        {(p) => (
          <Input {...p} name="startDate" type="date" value={start} onChange={(e) => setStart(e.target.value)} required />
        )}
      </Field>
      {halfDay ? (
        <input type="hidden" name="endDate" value={start} />
      ) : (
        <Field label="Last day">
          {(p) => (
            <Input {...p} name="endDate" type="date" min={start} value={end} onChange={(e) => setEnd(e.target.value)} required />
          )}
        </Field>
      )}
      <div className="sm:col-span-2">
        <Field label="Reason" hint="Weekends and holidays are not counted.">
          {(p) => <Input {...p} name="reason" required />}
        </Field>
      </div>
    </ActionForm>
  );
}
