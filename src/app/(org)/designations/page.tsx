import { NameListPage } from "@/features/structure/name-list-page";

export default function DesignationsPage() {
  return (
    <NameListPage list="designations" needs="designations.manage" title="Designations" one="designation" />
  );
}
