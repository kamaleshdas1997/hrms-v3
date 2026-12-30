import { pageWithOrg } from "@/server/org/with-org";

export default async function DashboardPage() {
  const name = await pageWithOrg(null, async ({ member }) => member.fullName);
  return (
    <>
      <h1 className="text-xl font-semibold">Welcome, {name}</h1>
      <p className="text-sm text-muted-foreground">Choose a section from the menu.</p>
    </>
  );
}
