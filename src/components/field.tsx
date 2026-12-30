import { useId } from "react";

import { Label } from "@/components/ui/label";

type Props = {
  label: string;
  hint?: string;
  children: (ids: { id: string; "aria-describedby"?: string }) => React.ReactNode;
};

/** A label, a control and an optional hint, tied together for screen readers. */
export function Field({ label, hint, children }: Props) {
  const id = useId();
  return (
    <div className="grid content-start gap-2">
      <Label htmlFor={id}>{label}</Label>
      {children({ id, "aria-describedby": hint ? `${id}-hint` : undefined })}
      {hint && (
        <p id={`${id}-hint`} className="text-sm text-muted-foreground">
          {hint}
        </p>
      )}
    </div>
  );
}
