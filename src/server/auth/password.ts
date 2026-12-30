import "server-only";

import { eq } from "drizzle-orm";

import { accounts } from "@/db/platform/schema";
import { db } from "@/server/db/client";

/** Opens the app to a user who has replaced their one-time password. */
export async function finishPasswordChange(authUserId: string) {
  await db()
    .update(accounts)
    .set({ mustChangePassword: false, tempPasswordExpiresAt: null })
    .where(eq(accounts.authUserId, authUserId));
}
