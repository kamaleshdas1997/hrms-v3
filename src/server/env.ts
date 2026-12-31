import "server-only";

import { z } from "zod";

const url = z.url();

const schema = z.object({
  DATABASE_TRANSACTION_POOL_URL: url,
  DATABASE_DIRECT_URL: url,
  NEXT_PUBLIC_SUPABASE_URL: url,
  SUPABASE_SECRET_KEY: z.string().min(1),
  DATABASE_POOL_MAX: z.coerce.number().int().positive().default(5),
});

let parsed: z.infer<typeof schema> | undefined;

/** Read on first use, so a build does not need runtime secrets. */
export function env() {
  return (parsed ??= schema.parse(process.env));
}
