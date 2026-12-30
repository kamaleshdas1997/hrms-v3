"use client";

import { useRouter } from "next/navigation";
import { useRef, useState, useTransition } from "react";

import { Button, type buttonVariants } from "@/components/ui/button";
import type { VariantProps } from "class-variance-authority";

type Result<T> = { ok: true; data: T } | { ok: false; error: string };

type Props<T> = {
  action: (formData: FormData) => Promise<Result<T>>;
  submit: string;
  variant?: VariantProps<typeof buttonVariants>["variant"];
  /** Asks this question before running. */
  confirm?: string;
  /** Where to go after success. Otherwise the page refreshes in place. */
  next?: string;
  /** Clears the form after success, for adding several items in a row. */
  clear?: boolean;
  onDone?: (data: T) => void;
  className?: string;
  children?: React.ReactNode;
};

/** Runs a server action, keeps what was typed when it fails, and shows the outcome. */
export function ActionForm<T>({
  action,
  submit,
  variant,
  confirm,
  next,
  clear,
  onDone,
  className,
  children,
}: Props<T>) {
  const router = useRouter();
  const form = useRef<HTMLFormElement>(null);
  const [pending, start] = useTransition();
  const [asking, setAsking] = useState(false);
  const [message, setMessage] = useState<{ error?: string; done?: boolean }>({});

  function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (confirm && !asking) return setAsking(true);
    const data = new FormData(event.currentTarget);
    setMessage({});
    start(async () => {
      const result = await action(data).catch(() => ({
        ok: false as const,
        error: "Could not reach the server. Try again.",
      }));
      setAsking(false);
      if (!result.ok) return setMessage({ error: result.error });
      setMessage({ done: true });
      if (clear) form.current?.reset();
      onDone?.(result.data);
      if (next) router.push(next);
      else router.refresh();
    });
  }

  return (
    <form ref={form} onSubmit={onSubmit} className={className ?? "grid gap-4"}>
      {children}
      {asking && <p className="text-sm">{confirm}</p>}
      <div className="flex items-center gap-3">
        <Button type="submit" variant={variant} disabled={pending}>
          {pending ? "Saving" : asking ? "Confirm" : submit}
        </Button>
        {asking && (
          <Button type="button" variant="ghost" onClick={() => setAsking(false)}>
            Cancel
          </Button>
        )}
        <span role="status" className="text-sm text-muted-foreground">
          {message.done && !onDone ? "Saved" : ""}
        </span>
      </div>
      {message.error && (
        <p role="alert" className="text-sm text-destructive">
          {message.error}
        </p>
      )}
    </form>
  );
}
