import { LogoutButton } from "@/features/auth/logout-button";
import { withOrg } from "@/server/org/with-org";

export default async function DashboardPage() {
  const { orgName, fullName } = await withOrg(null, async ({ orgName, member }) => ({
    orgName,
    fullName: member.fullName,
  }));
  return (
    <main className="grid gap-4 p-6 justify-items-start">
      <h1 className="text-xl font-semibold">{orgName}</h1>
      <p className="text-sm text-muted-foreground">Logged in as {fullName}</p>
      <LogoutButton />
    </main>
  );
}
