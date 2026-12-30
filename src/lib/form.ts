import type { ZodType } from "zod";

import { UserError } from "@/server/org/context";

/** Checks input and turns the first problem into a message for the user. */
export function parse<T>(schema: ZodType<T>, input: unknown): T {
  const result = schema.safeParse(input);
  if (!result.success) throw new UserError(result.error.issues[0].message);
  return result.data;
}

export const text = (form: FormData, name: string) => String(form.get(name) ?? "");
export const texts = (form: FormData, name: string) => form.getAll(name).map(String);
