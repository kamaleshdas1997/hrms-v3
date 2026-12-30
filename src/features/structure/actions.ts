"use server";

import { z } from "zod";

import { parse, text } from "@/lib/form";
import * as structure from "@/server/org/structure";
import { orgAction } from "@/server/org/with-org";

const listSchema = z.enum(["departments", "designations"]);
const needs = { departments: "departments.manage", designations: "designations.manage" } as const;

export async function addNameAction(list: structure.ListName, form: FormData) {
  const name = listSchema.parse(list);
  return orgAction(needs[name], (ctx) =>
    structure.addName(ctx, name, parse(structure.nameSchema, text(form, "name"))),
  );
}

export async function editNameAction(list: structure.ListName, id: string, form: FormData) {
  const name = listSchema.parse(list);
  return orgAction(needs[name], (ctx) =>
    structure.editName(ctx, name, parse(z.uuid(), id), {
      name: parse(structure.nameSchema, text(form, "name")),
      isActive: form.has("isActive"),
    }),
  );
}

export async function saveGroupAction(id: string | null, form: FormData) {
  return orgAction("groups.manage", (ctx) =>
    structure.saveGroup(
      ctx,
      parse(z.uuid().nullable(), id),
      parse(structure.groupSchema, {
        name: text(form, "name"),
        kind: text(form, "kind"),
        managerId: text(form, "managerId"),
        isActive: id === null || form.has("isActive"),
      }),
    ),
  );
}

export async function addComponentAction(form: FormData) {
  return orgAction("salary_components.manage", (ctx) =>
    structure.addComponent(ctx, parse(structure.componentSchema, Object.fromEntries(form))),
  );
}

export async function editComponentAction(id: string, form: FormData) {
  return orgAction("salary_components.manage", (ctx) =>
    structure.editComponent(ctx, parse(z.uuid(), id), {
      name: parse(structure.nameSchema, text(form, "name")),
      defaultValue: parse(structure.amountSchema, text(form, "defaultValue")),
      isActive: form.has("isActive"),
    }),
  );
}
