import "server-only";

import { drizzle } from "drizzle-orm/postgres-js";

import { env } from "@/server/env";
import { connectApp } from "./connection";

function create() {
  const { DATABASE_TRANSACTION_POOL_URL, DATABASE_POOL_MAX } = env();
  return drizzle({ client: connectApp(DATABASE_TRANSACTION_POOL_URL, DATABASE_POOL_MAX) });
}

const cache = globalThis as unknown as { hrmsDb?: ReturnType<typeof create> };

/** One pool per server process, kept across hot reloads. */
export function db() {
  return (cache.hrmsDb ??= create());
}
