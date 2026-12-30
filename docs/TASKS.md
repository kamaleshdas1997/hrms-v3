# HRMS task list

Tasks are in build order. Finish a phase, and pass its section in [CHECKLIST.md](CHECKLIST.md), before starting the next.

- **Done:** ✅ finished and checked, ☐ not finished.
- **IDs** are stable. Use them in branch names and commits, such as `T1.4-org-migrations`.
- **Needs** lists the tasks that must be done first.
- **Source:** [PLAN.md](PLAN.md)

**Stack:** Next.js, Tailwind, shadcn/ui, Supabase Auth, Postgres, Drizzle ORM.

## Phase 1: Foundation

Goal: two test orgs exist, and neither can read the other.

| Done | ID | Task | Needs |
| :---: | --- | --- | --- |
| ✅ | T1.1 | Create the Next.js app (16.5.2 or later) with TypeScript, Tailwind and shadcn/ui | – |
| ☐ | T1.2 | Create Supabase projects for development and production, turn the Data API off, and set up environment variables | – |
| ✅ | T1.3 | Add Drizzle with exact pinned versions, a pooled connection for the app and a direct connection for migrations | T1.1, T1.2 |
| ✅ | T1.4 | Prove the org migration runner: apply one SQL migration set to two schemas, with a version record in each. Check that generated SQL does not name `public` | T1.3 |
| ✅ | T1.5 | Create the `platform` schema: `organizations`, `accounts`, `super_admins`, `audit_log` | T1.3 |
| ✅ | T1.6 | Write the provisioning function that creates an org's schema, database role and tables | T1.4, T1.5 |
| ✅ | T1.7 | Write the `withOrg()` helper: check the user, check the permission, then set the org role and schema with `SET LOCAL` | T1.6 |
| ✅ | T1.8 | Add a lint rule that blocks direct database imports outside `src/server` | T1.7 |
| ✅ | T1.9 | Build login, logout and session refresh with Supabase Auth | T1.2, T1.5 |
| ✅ | T1.10 | Write isolation tests with two orgs, and run them with lint and type checks on every change | T1.7 |

**Still open:** T1.2 needs your Supabase account. Until then, phase 1 is checked against a local Postgres and a local copy of Supabase's login server.

## Phase 2: Onboarding

Goal: the super admin onboards an org, and its admin logs in.

| Done | ID | Task | Needs |
| :---: | --- | --- | --- |
| ✅ | T2.1 | Write the setup script that creates the super admin, and require two-factor login | T1.9 |
| ✅ | T2.2 | Build the super admin layout and org list | T2.1 |
| ✅ | T2.3 | Build the onboard-org form: name, contact email, domain. Reject a domain already in use | T2.2 |
| ✅ | T2.4 | Create the org and `admin@domain` login together, and undo earlier steps if one fails | T1.6, T2.3 |
| ✅ | T2.5 | Show the one-time password once with a copy button. Never store or log it | T2.4 |
| ✅ | T2.6 | Force a new password at first login, and expire one-time passwords after 72 hours | T2.5 |
| ✅ | T2.7 | Build org detail: suspend, reactivate, reset the admin password | T2.4 |
| ✅ | T2.8 | Record super admin actions in the platform audit log | T2.4 |

## Phase 3: Roles and people

Goal: an admin creates a role and a user, and that user's menu matches the role.

**Decided:** each person is in one group with one manager. Managers sit in a manager group, whose own manager is the next approval level.

| Done | ID | Task | Needs |
| :---: | --- | --- | --- |
| ✅ | T3.1 | Define the fixed permission list in code | T1.7 |
| ✅ | T3.2 | Create role tables and the default roles: Org Admin (locked), HR, Payroll, Employee | T3.1 |
| ✅ | T3.3 | Build role screens: create, copy, edit, choose permissions | T3.2 |
| ✅ | T3.4 | Enforce the safety rules: grant only permissions you hold, and keep at least one active Org Admin | T3.2 |
| ✅ | T3.5 | Build the org layout with a menu driven by permissions | T3.2 |
| ✅ | T3.6 | Build departments and designations: create, edit, deactivate | T3.5 |
| ✅ | T3.7 | Build manager and employee groups, each with one manager. Refuse circular management | T3.5 |
| ✅ | T3.8 | Build salary components: addition or deduction, fixed or percentage of base pay | T3.5 |
| ✅ | T3.9 | Create employee and salary tables, with a start date on every salary | T3.6, T3.8 |
| ✅ | T3.10 | Build the create-user form: department, designation, group, role, base pay, components. Save it in one transaction and show a one-time password | T2.5, T3.7, T3.9 |
| ✅ | T3.11 | Build the user list, edit, deactivate and password reset | T3.10 |
| ✅ | T3.12 | Build the salary change screen, which adds a new dated salary | T3.10 |
| ✅ | T3.13 | Build "My profile" | T3.10 |
| ✅ | T3.14 | Create the org audit log, and record salary and role changes | T3.10 |

## Phase 4: Leave

Goal: a request passes two approval levels, and a rejected one is flagged.

**Default:** one approval level, which each leave type can change to between one and five.

| Done | ID | Task | Needs |
| :---: | --- | --- | --- |
| ✅ | T4.1 | Build leave types: paid or unpaid, yearly allowance, number of approval levels | T3.5 |
| ✅ | T4.2 | Build the holiday calendar and weekend setting | T3.5 |
| ✅ | T4.3 | Create yearly leave balances for each employee | T4.1, T3.10 |
| ✅ | T4.4 | Build apply for leave: half days, overlap check, weekends and holidays skipped | T4.2, T4.3 |
| ✅ | T4.5 | Work out approvers from groups, moving up when a level is empty or is the applicant | T3.7, T4.1 |
| ✅ | T4.6 | Build the approvals inbox: approve or reject with a comment, level by level | T4.4, T4.5 |
| ✅ | T4.7 | Update balances on approval and cancellation | T4.6 |
| ✅ | T4.8 | Flag rejected, over-allowance and still-pending leave for payroll | T4.6 |
| ✅ | T4.9 | Build "My leave" with status, history and cancel | T4.4 |
| ✅ | T4.10 | Build the all-leave view for users with `leave.view_all` | T4.6 |

## Phase 5: Payroll

Goal: a monthly run matches payslips calculated by hand.

**Confirm first:** the country's payroll rules, whether leave is deducted from gross or base pay, and whether a second person must approve a run.

| Done | ID | Task | Needs |
| :---: | --- | --- | --- |
| ☐ | T5.1 | Write the payroll calculation module with no database access, using exact decimals | T3.8 |
| ☐ | T5.2 | Test it against hand-calculated cases, including the plan's worked example | T5.1 |
| ☐ | T5.3 | Add pro-rata pay for joiners, leavers and mid-month salary changes | T5.1 |
| ☐ | T5.4 | Add the daily-rate setting: calendar days, working days or fixed 30 | T5.1 |
| ☐ | T5.5 | Create payroll tables, with one run per month and payslip lines copied at calculation time | T3.9 |
| ☐ | T5.6 | Build the draft run: pick a month and calculate every active employee | T4.8, T5.1, T5.5 |
| ☐ | T5.7 | Build the review screen: keep, reduce or waive each flagged deduction, with a reason | T5.6 |
| ☐ | T5.8 | Add one-off additions and deductions, with a reason | T5.7 |
| ☐ | T5.9 | Keep the reviewer's decisions when a draft is recalculated | T5.7 |
| ☐ | T5.10 | Build approve and lock. Block it while any net pay is below zero | T5.7 |
| ☐ | T5.11 | Carry leave decided after locking into the next month as an adjustment | T5.10 |
| ☐ | T5.12 | Build "My payslips" for locked runs | T5.10 |
| ☐ | T5.13 | Build the CSV payment export and mark as paid | T5.10 |
| ☐ | T5.14 | Record payroll changes in the org audit log | T3.14, T5.7 |

## Phase 6: Launch

Goal: one pilot org completes a real month alongside its current process.

| Done | ID | Task | Needs |
| :---: | --- | --- | --- |
| ☐ | T6.1 | Build the audit log screen | T5.14 |
| ☐ | T6.2 | Set up an email provider, and send leave and payslip notices | T4.6, T5.12 |
| ☐ | T6.3 | Build dashboards for org users and the super admin | T5.13 |
| ☐ | T6.4 | Move production to a paid Supabase plan and test a backup restore | T1.2 |
| ☐ | T6.5 | Do a security review of permissions, isolation, login and logs | T5.14 |
| ☐ | T6.6 | Check mobile layout, keyboard use, and empty and error states | T6.3 |
| ☐ | T6.7 | Set up error monitoring with personal and salary data removed | T1.1 |
| ☐ | T6.8 | Load a pilot org and run one month in parallel | T6.1 to T6.7 |

## Later

Attendance, leave accrual and carry-forward, statutory tax rules, PDF payslips, bank integration, single sign-on, billing.
