import { asc, eq } from "drizzle-orm";
import { z } from "zod";

import { holidays, orgSettings } from "@/db/org/schema";
import type { OrgDb } from "@/server/db/run-in-org";
import type { OrgContext } from "./context";
import { nameSchema } from "./structure";

const DEFAULTS = { weekendDays: [0, 6] };

export async function getSettings(tx: OrgDb) {
  const [row] = await tx.select().from(orgSettings);
  return row ?? DEFAULTS;
}

export const weekendSchema = z
  .array(z.coerce.number().int().min(0).max(6))
  .max(6, { error: "Leave at least one working day." });

export async function saveWeekend({ tx }: OrgContext, weekendDays: number[]) {
  await tx
    .insert(orgSettings)
    .values({ weekendDays })
    .onConflictDoUpdate({ target: orgSettings.id, set: { weekendDays } });
}

export const holidaySchema = z.object({
  date: z.iso.date({ error: "Enter the date." }),
  name: nameSchema,
});

export function listHolidays(tx: OrgDb) {
  return tx.select().from(holidays).orderBy(asc(holidays.date));
}

export async function saveHoliday({ tx }: OrgContext, input: z.infer<typeof holidaySchema>) {
  await tx
    .insert(holidays)
    .values(input)
    .onConflictDoUpdate({ target: holidays.date, set: { name: input.name } });
}

export async function removeHoliday({ tx }: OrgContext, date: string) {
  await tx.delete(holidays).where(eq(holidays.date, date));
}
