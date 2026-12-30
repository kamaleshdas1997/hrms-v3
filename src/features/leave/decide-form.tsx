"use client";

import { ActionForm } from "@/components/action-form";
import { Input } from "@/components/ui/input";
import { decideAction } from "./actions";

/** Approve is one step. Rejecting asks for a reason. */
export function DecideForms({ id, level }: { id: string; level: number }) {
  return (
    <div className="flex flex-wrap items-start gap-6">
      <ActionForm action={decideAction.bind(null, id, level, "approved")} submit="Approve" />
      <ActionForm
        action={decideAction.bind(null, id, level, "rejected")}
        submit="Reject"
        variant="outline"
        className="flex flex-wrap items-center gap-3"
      >
        <Input name="comment" aria-label="Reason for rejecting" placeholder="Reason for rejecting" className="w-64" required />
      </ActionForm>
    </div>
  );
}
