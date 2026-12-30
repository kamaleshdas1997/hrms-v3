import Link from "next/link";

import { LogoutButton } from "@/features/auth/logout-button";

/** Only the frame. Each page and action checks access itself. */
export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <header className="flex items-center justify-between border-b px-6 py-3">
        <Link href="/admin" className="font-semibold">
          HRMS admin
        </Link>
        <LogoutButton />
      </header>
      <main className="grid gap-6 p-6">{children}</main>
    </>
  );
}
