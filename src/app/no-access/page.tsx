import { LogoutButton } from "@/features/auth/logout-button";

export default function NoAccessPage() {
  return (
    <main className="grid min-h-dvh place-content-center gap-4 p-4 text-center justify-items-center">
      <h1 className="text-xl font-semibold">You do not have access</h1>
      <p className="max-w-sm text-sm text-muted-foreground">
        Your account or organisation may be inactive. Ask your administrator for help.
      </p>
      <LogoutButton />
    </main>
  );
}
