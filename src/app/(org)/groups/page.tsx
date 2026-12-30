import { ActionForm } from "@/components/action-form";
import { ActiveBox } from "@/components/active-box";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { saveGroupAction } from "@/features/structure/actions";
import { listManagers } from "@/server/org/people";
import { listGroups } from "@/server/org/structure";
import { pageWithOrg } from "@/server/org/with-org";

type Group = Awaited<ReturnType<typeof listGroups>>[number];
const ROW = "flex flex-wrap items-center gap-3";

function GroupFields({ group, managers }: { group?: Group; managers: { id: string; name: string }[] }) {
  return (
    <>
      <Input name="name" aria-label="Group name" placeholder="Name" defaultValue={group?.name} required className="w-52" />
      <Select name="kind" aria-label="Kind" defaultValue={group?.kind ?? "employee"} className="w-44">
        <option value="employee">Employee group</option>
        <option value="manager">Manager group</option>
      </Select>
      <Select name="managerId" aria-label="Manager" defaultValue={group?.managerId ?? ""} required className="w-52">
        <option value="" disabled>
          Choose a manager
        </option>
        {group && !managers.some((m) => m.id === group.managerId) && (
          <option value={group.managerId}>{group.managerName} (deactivated)</option>
        )}
        {managers.map((m) => (
          <option key={m.id} value={m.id}>
            {m.name}
          </option>
        ))}
      </Select>
    </>
  );
}

export default async function GroupsPage() {
  const { groups, managers } = await pageWithOrg("groups.manage", async ({ tx }) => ({
    groups: await listGroups(tx),
    managers: await listManagers(tx),
  }));
  return (
    <>
      <div className="grid gap-1">
        <h1 className="text-xl font-semibold">Groups</h1>
        <p className="max-w-prose text-sm text-muted-foreground">
          A group&apos;s manager approves its members&apos; leave. Put managers in a manager group to
          add the next approval level. Choose each person&apos;s group on their user page.
        </p>
      </div>
      <ActionForm action={saveGroupAction.bind(null, null)} submit="Add group" clear className={ROW}>
        <GroupFields managers={managers} />
      </ActionForm>
      <ul className="grid gap-3">
        {groups.map((g) => (
          <li key={g.id}>
            <ActionForm action={saveGroupAction.bind(null, g.id)} submit="Save" variant="outline" className={ROW}>
              <GroupFields group={g} managers={managers} />
              <ActiveBox defaultChecked={g.isActive} />
              <span className="text-sm text-muted-foreground">
                {g.members} {g.members === 1 ? "member" : "members"}
              </span>
            </ActionForm>
          </li>
        ))}
      </ul>
    </>
  );
}
