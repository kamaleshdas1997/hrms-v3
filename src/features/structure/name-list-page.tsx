import { ActionForm } from "@/components/action-form";
import { ActiveBox } from "@/components/active-box";
import { Input } from "@/components/ui/input";
import type { Permission } from "@/lib/permissions";
import { type ListName, listNames } from "@/server/org/structure";
import { pageWithOrg } from "@/server/org/with-org";
import { addNameAction, editNameAction } from "./actions";

const ROW = "flex flex-wrap items-center gap-3";

/** The departments and designations screens. */
export async function NameListPage({
  list,
  needs,
  title,
  one,
}: {
  list: ListName;
  needs: Permission;
  title: string;
  one: string;
}) {
  const rows = await pageWithOrg(needs, ({ tx }) => listNames(tx, list));
  return (
    <>
      <h1 className="text-xl font-semibold">{title}</h1>
      <ActionForm action={addNameAction.bind(null, list)} submit={`Add ${one}`} clear className={ROW}>
        <Input name="name" aria-label={`New ${one} name`} placeholder="Name" required className="w-64" />
      </ActionForm>
      <ul className="grid gap-3">
        {rows.map((row) => (
          <li key={row.id}>
            <ActionForm
              action={editNameAction.bind(null, list, row.id)}
              submit="Save"
              variant="outline"
              className={ROW}
            >
              <Input
                name="name"
                aria-label={`${one} name`}
                defaultValue={row.name}
                required
                className="w-64"
              />
              <ActiveBox defaultChecked={row.isActive} />
            </ActionForm>
          </li>
        ))}
      </ul>
    </>
  );
}
