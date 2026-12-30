import { notFound } from "next/navigation";
import { z } from "zod";

import { OrgControls } from "@/features/orgs/org-controls";
import { formatDate, formatDateTime } from "@/lib/format";
import { getOrg } from "@/server/platform/orgs";

const ACTIONS: Record<string, string> = {
  "org.created": "Organisation created",
  "org.suspended": "Suspended",
  "org.reactivated": "Reactivated",
  "org.admin_password_reset": "Admin password reset",
};

export default async function OrgPage({ params }: PageProps<"/admin/orgs/[id]">) {
  const id = z.uuid().safeParse((await params).id);
  const org = id.success ? await getOrg(id.data) : null;
  if (!org) notFound();
  const facts = [
    ["Domain", org.domain],
    ["Admin login", org.adminEmail],
    ["Contact email", org.contactEmail],
    ["Status", org.status === "active" ? "Active" : "Suspended"],
    ["Created", formatDate(org.createdAt)],
  ];
  return (
    <>
      <h1 className="text-xl font-semibold">{org.name}</h1>
      <dl className="grid gap-x-8 gap-y-3 text-sm sm:grid-cols-2 lg:grid-cols-3">
        {facts.map(([label, value]) => (
          <div key={label}>
            <dt className="text-muted-foreground">{label}</dt>
            <dd className="break-words">{value}</dd>
          </div>
        ))}
      </dl>
      <OrgControls id={org.id} status={org.status} adminEmail={org.adminEmail} />
      <section className="grid gap-2">
        <h2 className="font-semibold">History</h2>
        <ul className="grid gap-1 text-sm">
          {org.log.map((entry) => (
            <li key={entry.id}>
              {ACTIONS[entry.action] ?? entry.action}{" "}
              <span className="text-muted-foreground">{formatDateTime(entry.createdAt)}</span>
            </li>
          ))}
        </ul>
      </section>
    </>
  );
}
