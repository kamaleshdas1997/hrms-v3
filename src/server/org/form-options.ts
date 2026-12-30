import type { OrgDb } from "@/server/db/run-in-org";
import { listGroups, listNames } from "./structure";

const active = <T extends { id: string; name: string; isActive: boolean }>(rows: T[], keep?: string | null) =>
  rows.filter((r) => r.isActive || r.id === keep).map(({ id, name }) => ({ id, name }));

/** Choices for the user form. A person's current choice stays listed even if switched off. */
export async function profileOptions(
  tx: OrgDb,
  current?: { departmentId: string | null; designationId: string | null; groupId: string | null },
) {
  return {
    departments: active(await listNames(tx, "departments"), current?.departmentId),
    designations: active(await listNames(tx, "designations"), current?.designationId),
    groups: active(await listGroups(tx), current?.groupId),
  };
}
