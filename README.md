# HRMS

A lightweight, multi-tenant HR, leave and payroll app for organisations of 100–200 employees.

- [Plan](docs/PLAN.md)
- [Task list](docs/TASKS.md)
- [Checklist](docs/CHECKLIST.md)

## Set up

You need Node 22 and a Supabase project on Postgres 16 or 17.

1. In Supabase, turn off the Data API and turn off new user sign-ups. The app creates every user itself.
2. Run `npm install`.
3. Copy `.env.example` to `.env.local` and fill it in.
4. Run `npm run db:setup` to create the `platform` schema and the app's restricted database login.
5. Run `npm run admin:create -- you@example.com` to create your super admin login.
6. Run `npm run dev`, open http://localhost:3000, log in and set up two-factor login straight away.

## Commands

| Command | What it does |
| --- | --- |
| `npm run dev` | Starts the app |
| `npm test` | Runs all tests. Needs a local Postgres, see below |
| `npm run lint`, `npm run typecheck` | Checks the code |
| `npm run db:setup` | Creates or updates the `platform` schema. Safe to repeat |
| `npm run admin:create -- <email>` | Creates a super admin and prints the password once |
| `npm run db:generate:org` | Writes a migration after you change `src/db/org/schema.ts` |
| `npm run db:generate:platform` | Writes a migration after you change `src/db/platform/schema.ts` |
| `npm run db:migrate:orgs` | Applies new org migrations to every org |

The tests create and drop their own databases on a local Postgres. Create the login they use once:

```sql
create role hrms_owner login createdb createrole password 'owner';
```

## How orgs are kept apart

- Each org has its own Postgres schema and its own database role.
- The app logs in as `hrms_app`, which has no access to any org by itself.
- `withOrg()` in `src/server/org/with-org.ts` checks the user and the permission. It then opens a transaction that switches to that one org.
- The lint rules stop other code from connecting to the database directly.

This protects against mistakes in the app's code. It does not protect against someone who can run their own SQL as `hrms_app`, because that login can switch to any org.
