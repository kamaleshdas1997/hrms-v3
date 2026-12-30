import { OnboardForm } from "@/features/orgs/onboard-form";
import { requireSuperAdmin } from "@/server/auth/actor";

export default async function NewOrgPage() {
  await requireSuperAdmin();
  return (
    <>
      <h1 className="text-xl font-semibold">Onboard organisation</h1>
      <OnboardForm />
    </>
  );
}
