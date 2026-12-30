import { ActionForm } from "@/components/action-form";
import { Input } from "@/components/ui/input";
import { removeHolidayAction, saveHolidayAction, saveWeekendAction } from "@/features/leave/actions";
import { getSettings, listHolidays } from "@/server/org/settings";
import { pageWithOrg } from "@/server/org/with-org";

const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

export default async function HolidaysPage() {
  const { settings, holidays } = await pageWithOrg("leave_types.manage", async ({ tx }) => ({
    settings: await getSettings(tx),
    holidays: await listHolidays(tx),
  }));
  return (
    <>
      <div className="grid gap-1">
        <h1 className="text-xl font-semibold">Weekends and holidays</h1>
        <p className="max-w-prose text-sm text-muted-foreground">
          These days are not counted as leave. Changes apply to new requests only.
        </p>
      </div>
      <section className="grid gap-3">
        <h2 className="font-semibold">Weekend</h2>
        <ActionForm action={saveWeekendAction} submit="Save weekend">
          <div className="flex flex-wrap gap-4">
            {DAYS.map((name, day) => (
              <label key={name} className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  name="days"
                  value={day}
                  defaultChecked={settings.weekendDays.includes(day)}
                  className="size-4 accent-primary"
                />
                {name}
              </label>
            ))}
          </div>
        </ActionForm>
      </section>
      <section className="grid gap-3">
        <h2 className="font-semibold">Holidays</h2>
        <ActionForm action={saveHolidayAction} submit="Add holiday" clear className="flex flex-wrap items-center gap-3">
          <Input name="date" type="date" aria-label="Date" required className="w-44" />
          <Input name="name" aria-label="Holiday name" placeholder="Name" required className="w-52" />
        </ActionForm>
        <ul className="grid gap-2">
          {holidays.map((h) => (
            <li key={h.date}>
              <ActionForm
                action={removeHolidayAction.bind(null, h.date)}
                submit="Remove"
                variant="ghost"
                className="flex flex-wrap items-center gap-3"
              >
                <span className="w-28 text-sm">{h.date}</span>
                <span className="w-52 text-sm">{h.name}</span>
              </ActionForm>
            </li>
          ))}
        </ul>
      </section>
    </>
  );
}
