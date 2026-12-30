# Lightweight multi-tenant HRMS plan

Status: 30 December 2026. Tasks are in [TASKS.md](TASKS.md) and acceptance checks in [CHECKLIST.md](CHECKLIST.md).

Build one Next.js app on one Supabase project, with a `platform` schema for the super admin and a separate Postgres schema for every organisation. Version 1 covers onboarding, roles, people, leave and monthly payouts for organisations of 100–200 employees.

## Key decisions

| Decision | Recommended | Why |
| --- | --- | --- |
| Tenant isolation | One schema per org | Matches the brief, and one org's data can be backed up, exported or removed alone |
| Data access | Drizzle on the server only, Supabase Data API off | Every read and write passes one permission check |
| Permissions | Fixed list in code, roles built by each org | Admins get flexibility without being able to invent permissions the app does not enforce |
| Leave approvers | Derived from groups and their managers | No separate approval chain to maintain |
| Percentage components | Always a percentage of base pay | No circular calculations |
| Unapproved leave | Deduction proposed automatically, settled in payroll review | Matches the brief and keeps a record of each negotiation |
| Payout | Calculate, lock, export and mark as paid | Bank transfers stay outside version 1 |

## Tenancy and isolation

Each org gets its own schema and its own database role, so a missed filter in the code cannot show one org another org's salaries.

```mermaid
flowchart TD
  S["Next.js server<br/>verifies the login, finds the org,<br/>opens a transaction limited to it"] --> A["Supabase Auth<br/>logins and passwords"]
  subgraph DB["One Supabase Postgres database"]
    P["platform<br/>orgs, accounts, audit log"]
    X["org_acme<br/>people, leave, salary, payroll"]
    Y["org_globex<br/>same tables, its own data"]
  end
  S -->|finds the org| P
  S -->|works inside that org| X
```

| Option | Strength | Cost | Verdict |
| --- | --- | --- | --- |
| Schema per org | Strong separation, easy export or removal of one org | Every migration runs once per org | **Recommended** |
| Shared tables with row-level security | One migration, suits thousands of orgs | One wrong policy can leak data | Revisit if you pass several hundred orgs |
| Supabase project per org | Strongest separation | Separate bill, login system and deployment for each org | Only for a client that demands it |

- **Schema name:** generated from a short id, such as `org_k3f9a2`, so renaming an org never touches the database.
- **Per request:** the server sets the org's role and schema with `SET LOCAL` inside a transaction. The setting ends with the transaction, which is what Supabase's transaction pooler on port 6543 [requires](https://supabase.com/docs/guides/database/connecting-to-postgres).
- **Fails closed:** org tables are never created in `public`, so a query without an org set returns an error, not data.
- **Data API off:** the browser uses Supabase only to log in. Supabase [supports switching the Data API off](https://supabase.com/docs/guides/api/securing-your-api) for apps like this.
- **Migrations:** one set of SQL files is applied to each org in turn, over a direct connection. Each org schema records its own version, so a failed run can resume.

## Onboarding and login

The super admin enters the org name, contact email and domain, and gets back an admin login with a one-time password.

1. The app checks that the domain is not already in use and reserves the org record.
2. It creates the org schema, tables, default roles and default settings.
3. It creates `admin@domain.com` in Supabase Auth with a random password. If any step fails, the earlier steps are undone.
4. The password is shown once, with a copy button, and is never stored by the app.
5. At first login the admin must set a new password before any other page opens.

Admins create employees through the same flow, and employee emails must use the org's domain. A one-time password expires after 72 hours, and an admin can issue a new one.

- **Password recovery:** `admin@domain.com` may not be a real mailbox. The super admin can therefore reset an org admin and pass the new password to the contact email.
- **One account, one org:** an email address belongs to a single org in version 1.
- **Suspension:** a suspended org or deactivated employee is blocked on the next request, because status is checked every time.
- **Super admin:** the account is created by a setup script, not a sign-up page, and requires two-factor login.

## Roles and permissions

The app ships a fixed list of permissions, and each org admin combines them into roles. A user can hold several roles and gets the total of their permissions.

| Area | Permissions |
| --- | --- |
| Users | `users.view`, `users.create`, `users.edit`, `users.deactivate`, `users.reset_password` |
| Roles | `roles.view`, `roles.manage`, `roles.assign` |
| Organisation | `departments.manage`, `designations.manage`, `groups.manage`, `settings.manage` |
| Leave | `leave.apply`, `leave_types.manage`, `leave.view_all`, `leave.decide_any` |
| Salary | `salary.view`, `salary.edit`, `salary_components.manage` |
| Payroll | `payroll.view`, `payroll.process`, `payroll.adjust`, `payroll.approve`, `payroll.mark_paid` |
| Audit | `audit.view` |

Each new org starts with four roles it can copy or edit: Org Admin, HR, Payroll and Employee. Org Admin itself is locked.

- **Managers need no special permission.** Managing a group lets them see and decide that group's leave, and nothing else.
- **Everyone sees their own** profile, leave and payslips.
- **No self-promotion:** a user can only grant permissions they already hold, and the last active Org Admin cannot be removed.
- **Super admin is separate.** It manages orgs and admin logins, and has no screen that shows an org's salaries.
- **Checks run on the server** in every page query and action. Next.js states that its proxy layer is [not an authorization boundary](https://nextjs.org/blog/december-2026-security-release), so it only handles redirects.

## Data model

The `platform` schema holds 4 tables, and every org schema holds the same 20.

### Platform schema

| Table | Holds |
| --- | --- |
| `organizations` | Name, contact email, domain (unique), schema name, status |
| `accounts` | Supabase user id, org, status, must-change-password flag, one-time password expiry |
| `super_admins` | Supabase user ids with platform access |
| `audit_log` | Super admin actions |

### Org schema

| Area | Tables | Main fields and rules |
| --- | --- | --- |
| People | `employees`, `departments`, `designations` | Employee needs a department, designation, joining date and salary |
| Groups | `groups`, `group_members` | Type (employee or manager), one manager per group, one group per employee |
| Access | `roles`, `role_permissions`, `employee_roles` | Permission keys come from the fixed list |
| Leave | `leave_types`, `leave_balances`, `leave_requests`, `leave_approvals`, `holidays` | Paid or unpaid, yearly allowance, half days, one approval row per level |
| Salary | `salary_components`, `employee_salaries`, `employee_salary_components` | Salaries carry a start date, so a raise never changes past months |
| Payroll | `payroll_runs`, `payslips`, `payslip_lines` | One run per month, lines copied at calculation time |

Org settings live with the org record in `platform`, and an org-level `audit_log` table records salary, role and payroll changes.

- **Money** is stored as exact decimals, never floating point.
- **Nothing with history is deleted.** Employees, departments and components are deactivated.
- **Creating an employee** saves the profile, group, role, base pay and salary components in one form and one transaction.

## Leave and approvals

Leave that is rejected, or still pending when payroll runs, is flagged with a proposed deduction that the payroll user settles.

```mermaid
flowchart LR
  E[Employee applies] --> Q{All approve?}
  Q -->|yes| OK[Leave approved] --> PS[Final payslip]
  Q -->|no, or still pending| F["Flagged<br/>deduction proposed"] --> R["Payroll review<br/>keep, reduce or waive"] --> PS
```

**Who approves.** An employee's group manager approves first. That manager belongs to a manager group, whose own manager is the next level. Each leave type sets how many levels it needs, with one as the default.

**When there is no approver.** If a level is empty, or the approver is the applicant, the request moves up. At the top it goes to anyone with `leave.decide_any`. The app refuses a group change that would make two people each other's manager.

| Situation | Effect on pay |
| --- | --- |
| Approved, paid type, within allowance | None |
| Approved, unpaid type | Deducted, not flagged |
| Approved, over the yearly allowance | Extra days deducted and flagged |
| Rejected or still pending at payroll | Deducted and flagged |
| Rejected, but the employee came to work | Payroll user waives the flag and records the reason |
| Decided after that month is locked | Added to the next month as an adjustment |

Weekends and holidays inside a request are not counted. Balances are a yearly allowance per leave type; monthly accrual and carry-forward come later.

## Salary and monthly payouts

Net pay is base pay plus additions, minus deductions, minus unpaid leave. Each component is an addition or a deduction, and is either a fixed amount or a percentage of base pay.

### Worked example

An employee has base pay of 40,000 and two flagged leave days in a 30-day month.

| Line | Rule | Amount |
| --- | --- | --: |
| Base pay | Fixed | 40,000.00 |
| Housing | Addition, 40% of base | 16,000.00 |
| Transport | Addition, fixed | 2,000.00 |
| **Gross pay** |  | **58,000.00** |
| Retirement | Deduction, 12% of base | −4,800.00 |
| Flagged leave | 2 days × 58,000 ÷ 30 | −3,866.67 |
| **Net pay** |  | **49,333.33** |

If the payroll user waives one of the two days, net pay becomes 51,266.67.

### Monthly run

1. **Draft:** the payroll user picks a month, and the app calculates a payslip for every active employee.
2. **Review:** flagged leave is listed first. The user keeps, reduces or waives each deduction and can add one-off lines. Every change needs a reason.
3. **Approve:** a user with `payroll.approve` locks the run. Payslips can no longer change, and employees can see them.
4. **Paid:** the user exports a payment file (CSV), pays through the bank, and marks the run as paid.

- **Daily rate:** gross pay divided by calendar days in the month. Each org can switch to working days or a fixed 30.
- **Joiners and leavers** are paid for the days they were employed.
- **Recalculating a draft** keeps the reviewer's decisions. A correction after locking goes into the next month.
- **Net pay below zero** blocks approval until someone resolves it.

## Screens and code structure

One app serves three areas, and the menu shows only what the user's permissions allow.

| Area | Screens |
| --- | --- |
| Super admin | Org list, onboard org, org detail (suspend, reset admin), audit log |
| Org management | Dashboard, users, roles, departments, designations, groups, leave types, holidays, salary components, payroll runs, settings |
| Every employee | My profile, apply for leave, my leave, my payslips, approvals (if they manage a group) |

```
src/
  app/
    (auth)/            login, set-password
    (platform)/admin/  super admin screens
    (org)/             org and employee screens
  features/            one folder per area: users, roles, leave, payroll
                       each with queries, actions, validation, components
  server/
    auth/              session, current user, permission checks
    db/                connection, org transaction helper
    provisioning/      create org, run org migrations
  db/
    platform/          Drizzle tables and migrations
    org/               Drizzle tables and migrations, shared by all orgs
  lib/payroll/         calculation only, no database access
  components/ui/       shadcn components
```

- **One way in:** all org queries go through a `withOrg()` helper that checks the user, checks the permission and sets the schema. A lint rule blocks direct database imports elsewhere.
- **Payroll maths stands alone**, so it can be tested without a database.
- **Versions:** start on Next.js 16.5.2 or later, the [current patched long-term release](https://nextjs.org/blog/december-2026-security-release). Drizzle's [Supabase guide](https://orm.drizzle.team/docs/connect-supabase) installs a release candidate, so pin one exact version.

## Build phases

Tenancy comes first because every later feature depends on it. Each phase ends with something you can click through.

| Phase | Delivers | Done when |
| --- | --- | --- |
| 1. Foundation | Project setup, `platform` schema, org migrations, `withOrg()` helper, login | Two test orgs exist, and automated tests prove neither can read the other |
| 2. Onboarding | Super admin screens, create org, one-time password, forced password change | You onboard an org and its admin logs in |
| 3. Roles and people | Roles, departments, designations, groups, salary components, create user with salary | An admin creates a role and a user whose menu matches that role |
| 4. Leave | Leave types, balances, holidays, apply, multi-level approval | A request passes two levels, and a rejected one is flagged |
| 5. Payroll | Monthly run, review of flagged leave, lock, payslips, CSV export | A run matches hand-calculated payslips to the cent |
| 6. Launch | Audit log screen, email notices, backup restore test, security review | One pilot org completes a real month alongside its current process |

Later candidates: attendance, leave accrual, statutory tax rules, PDF payslips, bank integration, single sign-on and billing.

## Risks

| Risk | Plan |
| --- | --- |
| Running one Drizzle migration set across many schemas needs a custom runner, and the generated SQL may name `public` directly | Prove the migration runner first in phase 1, before building screens |
| A migration fails partway through the orgs | Each org migrates in its own transaction, and new code must work with the previous version |
| One org's data shown to another | Separate database roles, plus isolation tests on every change |
| Wrong pay | Tested calculation module, locked runs, and a parallel month with the pilot org |
| Data loss | Use a paid Supabase plan for production. Free projects [cannot download backups and may be paused](https://supabase.com/docs/guides/deployment/going-into-prod) |

## Open questions

Phases 1 and 2 can start without these answers. The plan uses the assumption shown until you change it.

| Question | Assumed for now | Needed by |
| --- | --- | --- |
| What does “manager group” mean to you? | Managers sit in groups with their own manager, which creates the approval levels | Phase 3 |
| Can one employee belong to several groups? | No, one group each | Phase 3 |
| How many approval levels do your first orgs need? | One, adjustable per leave type | Phase 4 |
| Which country's payroll rules apply? | None. Tax and statutory items are entered as ordinary components | Phase 5 |
| Is a leave day deducted from gross pay or base pay? | Gross pay, by calendar days | Phase 5 |
| Should a second person approve each payroll run? | Optional. One user may hold both permissions | Phase 5 |
