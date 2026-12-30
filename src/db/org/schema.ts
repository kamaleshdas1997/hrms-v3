/**
 * Tables that exist once per org.
 *
 * They are declared without a schema on purpose. The org's schema is chosen per
 * transaction through search_path, so a query outside `runInOrg()` finds no table.
 * Use text columns with checks instead of pgEnum: enum types are harder to migrate
 * across many schemas.
 */
import { sql } from "drizzle-orm";
import {
  boolean,
  check,
  date,
  index,
  jsonb,
  numeric,
  pgTable,
  primaryKey,
  text,
  timestamp,
  unique,
  uuid,
} from "drizzle-orm/pg-core";

const createdAt = timestamp("created_at", { withTimezone: true }).notNull().defaultNow();

export const departments = pgTable("departments", {
  id: uuid("id").primaryKey().defaultRandom(),
  name: text("name").notNull().unique(),
  isActive: boolean("is_active").notNull().default(true),
  createdAt,
});

export const designations = pgTable("designations", {
  id: uuid("id").primaryKey().defaultRandom(),
  name: text("name").notNull().unique(),
  isActive: boolean("is_active").notNull().default(true),
  createdAt,
});

export const employees = pgTable(
  "employees",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    /** platform.accounts.id. Not a foreign key, because the org role cannot see platform. */
    accountId: uuid("account_id").notNull().unique(),
    fullName: text("full_name").notNull(),
    email: text("email").notNull().unique(),
    /** Null only for the first admin, who is created before any department exists. */
    departmentId: uuid("department_id").references(() => departments.id),
    designationId: uuid("designation_id").references(() => designations.id),
    joinedOn: date("joined_on"),
    status: text("status", { enum: ["active", "deactivated"] }).notNull().default("active"),
    createdAt,
  },
  (t) => [
    index("employees_department_id_idx").on(t.departmentId),
    index("employees_designation_id_idx").on(t.designationId),
    check("employees_status_valid", sql`${t.status} in ('active', 'deactivated')`),
  ],
);

export const roles = pgTable("roles", {
  id: uuid("id").primaryKey().defaultRandom(),
  name: text("name").notNull().unique(),
  description: text("description").notNull().default(""),
  /** Locked roles cannot be edited or deleted. */
  isLocked: boolean("is_locked").notNull().default(false),
  createdAt,
});

export const rolePermissions = pgTable(
  "role_permissions",
  {
    roleId: uuid("role_id")
      .notNull()
      .references(() => roles.id, { onDelete: "cascade" }),
    permission: text("permission").notNull(),
  },
  (t) => [primaryKey({ columns: [t.roleId, t.permission] })],
);

export const employeeRoles = pgTable(
  "employee_roles",
  {
    employeeId: uuid("employee_id")
      .notNull()
      .references(() => employees.id),
    roleId: uuid("role_id")
      .notNull()
      .references(() => roles.id),
  },
  (t) => [
    primaryKey({ columns: [t.employeeId, t.roleId] }),
    index("employee_roles_role_id_idx").on(t.roleId),
  ],
);

/**
 * The manager of a group approves for its members. A manager is a member of a manager
 * group, whose own manager is the next level up.
 */
export const groups = pgTable(
  "groups",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    name: text("name").notNull().unique(),
    kind: text("kind", { enum: ["employee", "manager"] }).notNull(),
    managerId: uuid("manager_id")
      .notNull()
      .references(() => employees.id),
    isActive: boolean("is_active").notNull().default(true),
    createdAt,
  },
  (t) => [
    index("groups_manager_id_idx").on(t.managerId),
    check("groups_kind_valid", sql`${t.kind} in ('employee', 'manager')`),
  ],
);

export const groupMembers = pgTable(
  "group_members",
  {
    /** The primary key, so nobody can be in two groups. */
    employeeId: uuid("employee_id")
      .primaryKey()
      .references(() => employees.id),
    groupId: uuid("group_id")
      .notNull()
      .references(() => groups.id),
  },
  (t) => [index("group_members_group_id_idx").on(t.groupId)],
);

/** Type and calculation never change after creation, so past salaries keep their meaning. */
export const salaryComponents = pgTable(
  "salary_components",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    name: text("name").notNull().unique(),
    type: text("type", { enum: ["addition", "deduction"] }).notNull(),
    calculation: text("calculation", { enum: ["fixed", "percentage"] }).notNull(),
    /** Suggested when the component is given to an employee. */
    defaultValue: numeric("default_value", { precision: 14, scale: 2 }).notNull(),
    isActive: boolean("is_active").notNull().default(true),
    createdAt,
  },
  (t) => [
    check("salary_components_type_valid", sql`${t.type} in ('addition', 'deduction')`),
    check("salary_components_calculation_valid", sql`${t.calculation} in ('fixed', 'percentage')`),
    check(
      "salary_components_value_valid",
      sql`${t.defaultValue} >= 0 and (${t.calculation} = 'fixed' or ${t.defaultValue} <= 100)`,
    ),
  ],
);

/** A raise adds a row. Rows are never edited, so past months never change. */
export const employeeSalaries = pgTable(
  "employee_salaries",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    employeeId: uuid("employee_id")
      .notNull()
      .references(() => employees.id),
    basePay: numeric("base_pay", { precision: 14, scale: 2 }).notNull(),
    effectiveFrom: date("effective_from").notNull(),
    createdAt,
  },
  (t) => [
    unique("employee_salaries_one_per_day").on(t.employeeId, t.effectiveFrom),
    check("employee_salaries_base_pay_positive", sql`${t.basePay} > 0`),
  ],
);

export const employeeSalaryComponents = pgTable(
  "employee_salary_components",
  {
    salaryId: uuid("salary_id")
      .notNull()
      .references(() => employeeSalaries.id),
    componentId: uuid("component_id")
      .notNull()
      .references(() => salaryComponents.id),
    value: numeric("value", { precision: 14, scale: 2 }).notNull(),
  },
  (t) => [
    primaryKey({ columns: [t.salaryId, t.componentId] }),
    check("employee_salary_components_value_valid", sql`${t.value} >= 0`),
  ],
);

/** Never holds salary amounts, because people who read it may not be allowed to see them. */
export const auditLog = pgTable(
  "audit_log",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    actorEmployeeId: uuid("actor_employee_id")
      .notNull()
      .references(() => employees.id),
    action: text("action").notNull(),
    subjectId: uuid("subject_id"),
    details: jsonb("details").$type<Record<string, unknown>>().notNull().default({}),
    createdAt,
  },
  (t) => [index("audit_log_created_at_idx").on(t.createdAt)],
);
