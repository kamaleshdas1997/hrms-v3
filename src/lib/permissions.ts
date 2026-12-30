/** The only permissions the app enforces. Orgs combine these into roles. */
export const PERMISSIONS = {
  "users.view": "See the user list",
  "users.create": "Create users",
  "users.edit": "Edit users",
  "users.deactivate": "Deactivate users",
  "users.reset_password": "Reset a user's password",
  "roles.view": "See roles",
  "roles.manage": "Create and edit roles",
  "roles.assign": "Give roles to users",
  "departments.manage": "Manage departments",
  "designations.manage": "Manage designations",
  "groups.manage": "Manage groups and their managers",
  "settings.manage": "Change organisation settings",
  "leave.apply": "Apply for leave",
  "leave_types.manage": "Manage leave types and holidays",
  "leave.view_all": "See everyone's leave",
  "leave.decide_any": "Approve or reject anyone's leave",
  "salary.view": "See salaries",
  "salary.edit": "Change salaries",
  "salary_components.manage": "Manage salary components",
  "payroll.view": "See payroll runs",
  "payroll.process": "Create and recalculate payroll runs",
  "payroll.adjust": "Change deductions and add one-off lines",
  "payroll.approve": "Approve and lock payroll runs",
  "payroll.mark_paid": "Export payments and mark runs as paid",
  "audit.view": "See the audit log",
} as const;

export type Permission = keyof typeof PERMISSIONS;

export const ALL_PERMISSIONS = Object.keys(PERMISSIONS) as Permission[];

export function isPermission(value: string): value is Permission {
  return Object.hasOwn(PERMISSIONS, value);
}

export const ORG_ADMIN_ROLE = "Org Admin";

export const DEFAULT_ROLES: {
  name: string;
  description: string;
  isLocked: boolean;
  permissions: Permission[];
}[] = [
  {
    name: ORG_ADMIN_ROLE,
    description: "Full access to the organisation",
    isLocked: true,
    permissions: ALL_PERMISSIONS,
  },
  {
    name: "HR",
    description: "People, structure and leave",
    isLocked: false,
    permissions: [
      "users.view",
      "users.create",
      "users.edit",
      "users.deactivate",
      "users.reset_password",
      "roles.view",
      "roles.assign",
      "departments.manage",
      "designations.manage",
      "groups.manage",
      "leave.apply",
      "leave_types.manage",
      "leave.view_all",
      "leave.decide_any",
      "salary.view",
      "salary.edit",
    ],
  },
  {
    name: "Payroll",
    description: "Salaries and monthly payouts",
    isLocked: false,
    permissions: [
      "users.view",
      "leave.apply",
      "leave.view_all",
      "salary.view",
      "salary.edit",
      "salary_components.manage",
      "payroll.view",
      "payroll.process",
      "payroll.adjust",
      "payroll.approve",
      "payroll.mark_paid",
    ],
  },
  {
    name: "Employee",
    description: "Own profile, leave and payslips",
    isLocked: false,
    permissions: ["leave.apply"],
  },
];

const inArea = (...prefixes: string[]) =>
  ALL_PERMISSIONS.filter((p) => prefixes.includes(p.split(".")[0]));

/** How permissions are grouped on the role screen. */
export const PERMISSION_AREAS: { title: string; permissions: Permission[] }[] = [
  { title: "Users and roles", permissions: inArea("users", "roles") },
  { title: "Organisation", permissions: inArea("departments", "designations", "groups", "settings") },
  { title: "Leave", permissions: inArea("leave", "leave_types") },
  { title: "Salary", permissions: inArea("salary", "salary_components") },
  { title: "Payroll", permissions: inArea("payroll") },
  { title: "Audit", permissions: inArea("audit") },
];
