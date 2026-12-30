import { NameListPage } from "@/features/structure/name-list-page";

export default function DepartmentsPage() {
  return (
    <NameListPage list="departments" needs="departments.manage" title="Departments" one="department" />
  );
}
