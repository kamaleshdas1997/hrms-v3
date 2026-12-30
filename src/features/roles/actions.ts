"use server";

import { z } from "zod";

import { parse, text, texts } from "@/lib/form";
import { roleSchema, saveRole } from "@/server/org/roles";
import { orgAction } from "@/server/org/with-org";

export async function saveRoleAction(id: string | null, form: FormData) {
  return orgAction("roles.manage", (ctx) =>
    saveRole(
      ctx,
      parse(z.uuid().nullable(), id),
      parse(roleSchema, {
        name: text(form, "name"),
        description: text(form, "description"),
        permissions: texts(form, "permissions"),
      }),
    ),
  );
}
