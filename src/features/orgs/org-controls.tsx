"use client";

import { useState, useTransition } from "react";

import { Button } from "@/components/ui/button";
import { changeOrgStatus, resetOrgAdmin } from "./actions";
import { OneTimeLogin } from "@/components/one-time-login";

type Props = { id: string; status: "active" | "suspended"; adminEmail: string };

export function OrgControls({ id, status, adminEmail }: Props) {
  const [confirming, setConfirming] = useState<"status" | "reset" | null>(null);
  const [login, setLogin] = useState<{ email: string; password: string } | null>(null);
  const [error, setError] = useState("");
  const [pending, start] = useTransition();
  const suspend = status === "active";

  function run(work: () => Promise<void>) {
    setError("");
    start(async () => {
      try {
        await work();
      } catch {
        setError("That did not work. Reload the page and try again.");
      }
      setConfirming(null);
    });
  }

  return (
    <div className="grid gap-4 justify-items-start">
      {confirming ? (
        <div className="grid gap-3">
          <p className="text-sm">
            {confirming === "reset"
              ? `Replace the password for ${adminEmail}? The current one stops working.`
              : suspend
                ? "Suspend this organisation? Nobody in it will be able to use the app."
                : "Reactivate this organisation?"}
          </p>
          <div className="flex gap-2">
            <Button
              disabled={pending}
              onClick={() =>
                run(async () => {
                  if (confirming === "reset") setLogin(await resetOrgAdmin(id));
                  else await changeOrgStatus(id, suspend ? "suspended" : "active");
                })
              }
            >
              Confirm
            </Button>
            <Button variant="outline" disabled={pending} onClick={() => setConfirming(null)}>
              Cancel
            </Button>
          </div>
        </div>
      ) : (
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" onClick={() => setConfirming("reset")}>
            Reset admin password
          </Button>
          <Button variant="outline" onClick={() => setConfirming("status")}>
            {suspend ? "Suspend" : "Reactivate"}
          </Button>
        </div>
      )}
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      {login && <OneTimeLogin {...login} />}
    </div>
  );
}
