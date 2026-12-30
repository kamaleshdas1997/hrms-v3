import { sql } from "drizzle-orm";
import { boolean, check, index, jsonb, pgSchema, text, timestamp, uuid } from "drizzle-orm/pg-core";

export const platform = pgSchema("platform");

const createdAt = timestamp("created_at", { withTimezone: true }).notNull().defaultNow();

export const organizations = platform.table(
  "organizations",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    name: text("name").notNull(),
    contactEmail: text("contact_email").notNull(),
    domain: text("domain").notNull().unique(),
    /** Name of both the org's Postgres schema and its database role. */
    schemaName: text("schema_name").notNull().unique(),
    status: text("status", { enum: ["active", "suspended"] }).notNull().default("active"),
    createdAt,
  },
  (t) => [
    check("organizations_domain_lower", sql`${t.domain} = lower(${t.domain})`),
    check("organizations_schema_name_format", sql`${t.schemaName} ~ '^org_[a-z0-9]{8,32}$'`),
    check("organizations_status_valid", sql`${t.status} in ('active', 'suspended')`),
  ],
);

/** Maps a Supabase Auth user to exactly one org. */
export const accounts = platform.table(
  "accounts",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    authUserId: uuid("auth_user_id").notNull().unique(),
    orgId: uuid("org_id")
      .notNull()
      .references(() => organizations.id),
    email: text("email").notNull().unique(),
    status: text("status", { enum: ["active", "deactivated"] }).notNull().default("active"),
    mustChangePassword: boolean("must_change_password").notNull().default(true),
    tempPasswordExpiresAt: timestamp("temp_password_expires_at", { withTimezone: true }),
    createdAt,
  },
  (t) => [
    index("accounts_org_id_idx").on(t.orgId),
    check("accounts_email_lower", sql`${t.email} = lower(${t.email})`),
    check("accounts_status_valid", sql`${t.status} in ('active', 'deactivated')`),
  ],
);

export const superAdmins = platform.table("super_admins", {
  authUserId: uuid("auth_user_id").primaryKey(),
  email: text("email").notNull().unique(),
  createdAt,
});

export const platformAuditLog = platform.table(
  "audit_log",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    actorAuthUserId: uuid("actor_auth_user_id"),
    orgId: uuid("org_id").references(() => organizations.id),
    action: text("action").notNull(),
    details: jsonb("details").$type<Record<string, unknown>>().notNull().default({}),
    createdAt,
  },
  (t) => [index("audit_log_created_at_idx").on(t.createdAt)],
);
