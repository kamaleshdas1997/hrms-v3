import Link from "next/link";

import { LogoutButton } from "@/features/auth/logout-button";
import type { Permission } from "@/lib/permissions";
import { isApprover } from "@/server/org/leave";
import { withOrg } from "@/server/org/with-org";

const MENU: { href: string; label: string; needs?: Permission | "approver" }[] = [
  { href: "/dashboard", label: "Dashboard" },
  { href: "/profile", label: "My profile" },
  { href: "/leave", label: "My leave" },
  { href: "/approvals", label: "Approvals", needs: "approver" },
  { href: "/people", label: "Users", needs: "users.view" },
  { href: "/roles", label: "Roles", needs: "roles.view" },
  { href: "/departments", label: "Departments", needs: "departments.manage" },
  { href: "/designations", label: "Designations", needs: "designations.manage" },
  { href: "/groups", label: "Groups", needs: "groups.manage" },
  { href: "/leave-types", label: "Leave types", needs: "leave_types.manage" },
  { href: "/holidays", label: "Holidays", needs: "leave_types.manage" },
  { href: "/salary-components", label: "Salary components", needs: "salary_components.manage" },
];

/** Hiding a link is a convenience. Each page and action checks the permission itself. */
export default async function OrgLayout({ children }: { children: React.ReactNode }) {
  const { orgName, menu } = await withOrg(null, async (ctx) => {
    const approver = await isApprover(ctx);
    return {
      orgName: ctx.org.name,
      menu: MENU.filter(({ needs }) => {
        if (!needs) return true;
        return needs === "approver" ? approver : ctx.member.permissions.has(needs);
      }),
    };
  });
  return (
    <>
      <header className="flex items-center justify-between gap-4 border-b px-6 py-3">
        <span className="font-semibold">{orgName}</span>
        <LogoutButton />
      </header>
      <div className="grid flex-1 content-start md:grid-cols-[13rem_1fr] md:content-stretch">
        <nav aria-label="Main" className="flex gap-1 overflow-x-auto border-b p-3 md:flex-col md:border-r md:border-b-0">
          {menu.map((m) => (
            <Link
              key={m.href}
              href={m.href}
              className="rounded-md px-3 py-2 text-sm whitespace-nowrap hover:bg-accent"
            >
              {m.label}
            </Link>
          ))}
        </nav>
        <main className="grid min-w-0 content-start gap-6 p-6">{children}</main>
      </div>
    </>
  );
}
