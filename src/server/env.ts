import "server-only";

import { z } from "zod";

const schema = z.object({
  DATABASE_URL: z.url(),
  DATABASE_POOL_MAX: z.coerce.number().int().positive().default(5),
});

let parsed: z.infer<typeof schema> | undefined;

/** Read on first use, so a build does not need runtime secrets. */
export function env() {
  return (parsed ??= schema.parse(process.env));
}
