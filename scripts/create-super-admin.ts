import { randomUUID } from "node:crypto";

import { z } from "zod";

import { supabaseLoginAdmin } from "@/server/auth/login-admin";
import { newTempPassword } from "@/server/auth/temp-password";
import { connectAdmin } from "@/server/db/connection";
import { requireEnv } from "./env";

const email = z.string().trim().toLowerCase().pipe(z.email()).parse(process.argv[2]);
const logins = supabaseLoginAdmin(
  requireEnv("NEXT_PUBLIC_SUPABASE_URL"),
  requireEnv("SUPABASE_SECRET_KEY"),
);
const admin = connectAdmin(requireEnv("DATABASE_DIRECT_URL"));
const id = randomUUID();
const password = newTempPassword(24);

try {
  await admin.begin(async (tx) => {
    await tx`insert into platform.super_admins (auth_user_id, email) values (${id}, ${email})`;
    await logins.create({ id, email, password });
  });
  console.log(`Super admin: ${email}\nPassword:    ${password}`);
  console.log("Save it in a password manager. Then log in at once and set up two-factor login.");
} finally {
  await admin.end();
}
