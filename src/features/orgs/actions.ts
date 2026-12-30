"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import * as orgs from "@/server/platform/orgs";

export type OnboardState = {
  values?: { name: string; contactEmail: string; domain: string };
  result?: orgs.OnboardResult;
};

export async function onboardOrg(_state: OnboardState, formData: FormData): Promise<OnboardState> {
  const text = (key: string) => String(formData.get(key) ?? "");
  const values = {
    name: text("name"),
    contactEmail: text("contactEmail"),
    domain: text("domain"),
  };
  return { values, result: await orgs.createOrg(values) };
}

export async function changeOrgStatus(id: string, status: "active" | "suspended") {
  await orgs.setOrgStatus(z.uuid().parse(id), z.enum(["active", "suspended"]).parse(status));
  revalidatePath("/admin", "layout");
}

export async function resetOrgAdmin(id: string) {
  const login = await orgs.resetOrgAdmin(z.uuid().parse(id));
  revalidatePath(`/admin/orgs/${id}`);
  return login;
}
