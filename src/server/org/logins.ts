import "server-only";

import { type LoginAdmin, supabaseLoginAdmin } from "@/server/auth/login-admin";
import { env } from "@/server/env";

/**
 * Supabase logins are not part of the database transaction. If `fn` creates one and the
 * work then fails, even at commit, this removes it again.
 */
export async function withLogins<T extends { ok: boolean }>(fn: (logins: LoginAdmin) => Promise<T>) {
  const logins = supabaseLoginAdmin(env().NEXT_PUBLIC_SUPABASE_URL, env().SUPABASE_SECRET_KEY);
  const created: string[] = [];
  const result = await fn({
    ...logins,
    async create(login) {
      await logins.create(login);
      created.push(login.id);
    },
  });
  if (!result.ok) for (const id of created) await logins.remove(id);
  return result;
}
