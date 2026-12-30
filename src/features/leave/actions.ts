"use server";

import { z } from "zod";

import { parse, text, texts } from "@/lib/form";
import * as leave from "@/server/org/leave";
import * as settings from "@/server/org/settings";
import { orgAction } from "@/server/org/with-org";

export async function addLeaveTypeAction(form: FormData) {
  return orgAction("leave_types.manage", (ctx) =>
    leave.addLeaveType(
      ctx,
      parse(leave.leaveTypeSchema, {
        ...Object.fromEntries(form),
        isPaid: text(form, "isPaid") === "yes",
      }),
    ),
  );
}

export async function editLeaveTypeAction(id: string, form: FormData) {
  return orgAction("leave_types.manage", (ctx) =>
    leave.editLeaveType(
      ctx,
      parse(z.uuid(), id),
      parse(leave.leaveTypeEditSchema, {
        ...Object.fromEntries(form),
        isActive: form.has("isActive"),
      }),
    ),
  );
}

export async function saveWeekendAction(form: FormData) {
  return orgAction("leave_types.manage", (ctx) =>
    settings.saveWeekend(ctx, parse(settings.weekendSchema, texts(form, "days"))),
  );
}

export async function saveHolidayAction(form: FormData) {
  return orgAction("leave_types.manage", (ctx) =>
    settings.saveHoliday(ctx, parse(settings.holidaySchema, Object.fromEntries(form))),
  );
}

export async function removeHolidayAction(date: string) {
  return orgAction("leave_types.manage", (ctx) =>
    settings.removeHoliday(ctx, parse(z.iso.date(), date)),
  );
}

export async function applyAction(form: FormData) {
  return orgAction("leave.apply", (ctx) =>
    leave.applyForLeave(
      ctx,
      parse(leave.applySchema, {
        ...Object.fromEntries(form),
        halfDay: form.has("halfDay"),
      }),
    ),
  );
}

export async function cancelAction(id: string) {
  return orgAction(null, (ctx) => leave.cancelLeave(ctx, parse(z.uuid(), id)));
}

/** Needs no fixed permission: decideLeave() checks that this request is waiting for the user. */
export async function decideAction(
  id: string,
  level: number,
  decision: "approved" | "rejected",
  form: FormData,
) {
  return orgAction(null, (ctx) =>
    leave.decideLeave(
      ctx,
      parse(z.uuid(), id),
      parse(z.number().int().positive(), level),
      parse(leave.decisionSchema, { decision, comment: text(form, "comment") }),
    ),
  );
}
