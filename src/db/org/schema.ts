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
  pgTable,
  primaryKey,
  text,
  timestamp,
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
