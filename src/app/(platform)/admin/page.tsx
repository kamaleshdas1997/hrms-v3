import Link from "next/link";

import { Button } from "@/components/ui/button";
import { formatDate } from "@/lib/format";
import { listOrgs } from "@/server/platform/orgs";

export default async function OrgsPage() {
  const orgs = await listOrgs();
  return (
    <>
      <div className="flex items-center justify-between gap-4">
        <h1 className="text-xl font-semibold">Organisations</h1>
        <Button asChild>
          <Link href="/admin/orgs/new">Onboard organisation</Link>
        </Button>
      </div>
      {orgs.length === 0 ? (
        <p className="text-sm text-muted-foreground">No organisations yet. Onboard the first one.</p>
      ) : (
        <div className="overflow-x-auto rounded-lg border">
          <table className="w-full text-left text-sm">
            <thead className="border-b text-muted-foreground">
              <tr>
                {["Name", "Domain", "Status", "Active logins", "Created"].map((h) => (
                  <th key={h} scope="col" className="px-4 py-2 font-medium">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {orgs.map((org) => (
                <tr key={org.id} className="border-b last:border-0">
                  <td className="px-4 py-2 font-medium">
                    <Link href={`/admin/orgs/${org.id}`} className="underline-offset-4 hover:underline">
                      {org.name}
                    </Link>
                  </td>
                  <td className="px-4 py-2">{org.domain}</td>
                  <td className="px-4 py-2 capitalize">{org.status}</td>
                  <td className="px-4 py-2">{org.logins}</td>
                  <td className="px-4 py-2 whitespace-nowrap">{formatDate(org.createdAt)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
