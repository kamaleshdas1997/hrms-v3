import { createClient } from "@supabase/supabase-js";

/** Creating and resetting logins. An interface, so tests can stand in for Supabase. */
export interface LoginAdmin {
  create(login: { id: string; email: string; password: string }): Promise<void>;
  setPassword(id: string, password: string): Promise<void>;
  remove(id: string): Promise<void>;
}

export class EmailInUseError extends Error {}

/** Needs the secret key, so use it on the server only. */
export function supabaseLoginAdmin(url: string, secretKey: string): LoginAdmin {
  const { admin } = createClient(url, secretKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  }).auth;
  return {
    async create({ id, email, password }) {
      const { error } = await admin.createUser({ id, email, password, email_confirm: true });
      if (error?.code === "email_exists") throw new EmailInUseError(email);
      if (error) throw error;
    },
    async setPassword(id, password) {
      const { error } = await admin.updateUserById(id, { password });
      if (error) throw error;
    },
    async remove(id) {
      const { error } = await admin.deleteUser(id);
      if (error && error.status !== 404) throw error;
    },
  };
}
