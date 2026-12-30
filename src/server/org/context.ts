import type { OrgInfo } from "@/server/auth/resolve-actor";
import type { OrgDb } from "@/server/db/run-in-org";
import type { OrgMember } from "./permissions";

/** What every org function receives. `tx` can only reach this org. */
export type OrgContext = { tx: OrgDb; member: OrgMember; org: OrgInfo };

/** A problem the user can fix. Its message is shown to them as it is. */
export class UserError extends Error {}

export type ActionResult<T = unknown> = { ok: true; data: T } | { ok: false; error: string };
