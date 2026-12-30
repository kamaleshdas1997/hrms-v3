import { auditLog } from "@/db/org/schema";
import type { OrgContext } from "./context";

export type AuditAction =
  | "user.created"
  | "user.edited"
  | "user.deactivated"
  | "user.reactivated"
  | "user.password_reset"
  | "user.roles_changed"
  | "salary.changed"
  | "role.created"
  | "role.edited";

/** Do not pass salary amounts or passwords in `details`. */
export async function audit(
  { tx, member }: OrgContext,
  action: AuditAction,
  subjectId: string,
  details: Record<string, unknown> = {},
) {
  await tx
    .insert(auditLog)
    .values({ actorEmployeeId: member.employeeId, action, subjectId, details });
}
