import { SalaryHistory } from "@/features/people/salary-history";
import { getPerson } from "@/server/org/people";
import { listSalaries } from "@/server/org/salaries";
import { pageWithOrg } from "@/server/org/with-org";

export default async function ProfilePage() {
  const { person, salaries } = await pageWithOrg(null, async ({ tx, member }) => ({
    person: (await getPerson(tx, member.employeeId))!,
    salaries: await listSalaries(tx, member.employeeId),
  }));
  const facts = [
    ["Email", person.email],
    ["Department", person.department],
    ["Designation", person.designation],
    ["Group", person.group],
    ["Joined", person.joinedOn],
    ["Roles", person.roles.map((r) => r.name).join(", ")],
  ];
  return (
    <>
      <h1 className="text-xl font-semibold">{person.fullName}</h1>
      <dl className="grid gap-x-8 gap-y-3 text-sm sm:grid-cols-2 lg:grid-cols-3">
        {facts.map(([label, value]) => (
          <div key={label}>
            <dt className="text-muted-foreground">{label}</dt>
            <dd>{value || "Not set"}</dd>
          </div>
        ))}
      </dl>
      <section className="grid gap-3">
        <h2 className="font-semibold">My salary</h2>
        <SalaryHistory salaries={salaries} />
      </section>
    </>
  );
}
