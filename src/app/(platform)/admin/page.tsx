import { LogoutButton } from "@/features/auth/logout-button";
import { requireSuperAdmin } from "@/server/auth/actor";

export default async function AdminPage() {
  const actor = await requireSuperAdmin();
  return (
    <main className="grid gap-4 p-6 justify-items-start">
      <h1 className="text-xl font-semibold">Super admin</h1>
      <p className="text-sm text-muted-foreground">Logged in as {actor.email}</p>
      <LogoutButton />
    </main>
  );
}
