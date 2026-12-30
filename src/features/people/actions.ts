"use server";

import { z } from "zod";

import { parse, text, texts } from "@/lib/form";
import { withLogins } from "@/server/org/logins";
import * as people from "@/server/org/people";
import { addSalary, salarySchema } from "@/server/org/salaries";
import { orgAction } from "@/server/org/with-org";

const profile = (form: FormData) => ({
  fullName: text(form, "fullName"),
  departmentId: text(form, "departmentId"),
  designationId: text(form, "designationId"),
  groupId: text(form, "groupId") || null,
  joinedOn: text(form, "joinedOn"),
});

/** Each ticked component has a value field named after it. */
const salary = (form: FormData) => ({
  basePay: text(form, "basePay"),
  components: texts(form, "componentIds").map((componentId) => ({
    componentId,
    value: text(form, `value-${componentId}`),
  })),
});

export async function createUserAction(form: FormData) {
  return withLogins((logins) =>
    orgAction(["users.create", "roles.assign", "salary.edit"], (ctx) =>
      people.createUser(
        ctx,
        logins,
        parse(people.newUserSchema, {
          ...profile(form),
          email: text(form, "email"),
          roleIds: texts(form, "roleIds"),
          salary: salary(form),
        }),
      ),
    ),
  );
}

export async function editUserAction(id: string, form: FormData) {
  return orgAction("users.edit", (ctx) =>
    people.editUser(ctx, parse(z.uuid(), id), parse(people.profileSchema, profile(form))),
  );
}

export async function setRolesAction(id: string, form: FormData) {
  return orgAction("roles.assign", (ctx) =>
    people.setRoles(ctx, parse(z.uuid(), id), parse(z.array(z.uuid()), texts(form, "roleIds"))),
  );
}

export async function setUserStatusAction(id: string, status: "active" | "deactivated") {
  return orgAction("users.deactivate", (ctx) =>
    people.setUserStatus(
      ctx,
      parse(z.uuid(), id),
      parse(z.enum(["active", "deactivated"]), status),
    ),
  );
}

export async function resetPasswordAction(id: string) {
  return withLogins((logins) =>
    orgAction("users.reset_password", (ctx) =>
      people.resetUserPassword(ctx, logins, parse(z.uuid(), id)),
    ),
  );
}

export async function changeSalaryAction(id: string, form: FormData) {
  return orgAction(["salary.view", "salary.edit"], (ctx) =>
    addSalary(
      ctx,
      parse(z.uuid(), id),
      parse(z.iso.date({ error: "Enter the start date." }), text(form, "effectiveFrom")),
      parse(salarySchema, salary(form)),
    ),
  );
}
