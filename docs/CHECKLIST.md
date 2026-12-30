# HRMS checklist

Tick an item only after seeing it work. A phase is done when all its boxes are ticked. Task IDs refer to [TASKS.md](TASKS.md).

## Decisions to confirm

- [ ] What "manager group" means (assumed: managers sit in groups with their own manager)
- [ ] Whether an employee can be in several groups (assumed: one)
- [ ] Approval levels for the first orgs (assumed: one, adjustable per leave type)
- [ ] Country payroll rules (assumed: none, entered as ordinary components)
- [ ] Leave deducted from gross or base pay (assumed: gross, by calendar days)
- [ ] Second person to approve payroll (assumed: optional)

## Phase 1: Foundation

**Delivered**

- [ ] App runs locally and on a deployed preview (T1.1)
- [ ] Data API is off in both Supabase projects (T1.2)
- [ ] `platform` schema is in place (T1.5)
- [ ] One command migrates every org schema (T1.4)

**Accepted when**

- [ ] Two test orgs exist with identical tables and separate data
- [ ] A test acting as org A gets an error when it reads org B
- [ ] A query with no org set returns an error, not data
- [ ] A migration that fails on one org leaves that org unchanged, and a rerun finishes the job
- [ ] Isolation tests, lint and type checks run on every change
- [ ] No secret key reaches the browser

## Phase 2: Onboarding

**Delivered**

- [ ] Super admin login with two-factor (T2.1)
- [ ] Org list, onboarding form and org detail (T2.2, T2.3, T2.7)

**Accepted when**

- [ ] Onboarding an org shows a working `admin@domain` login
- [ ] The one-time password cannot be seen again after leaving the page
- [ ] The one-time password is absent from the app's tables and logs
- [ ] No other page opens until the new password is set
- [ ] A one-time password older than 72 hours is refused
- [ ] A duplicate domain is refused
- [ ] A failure partway through leaves no org, schema or login behind
- [ ] A suspended org is blocked on its next request
- [ ] An org admin cannot open any super admin page

## Phase 3: Roles and people

**Delivered**

- [ ] Roles, departments, designations, groups and salary components (T3.3, T3.6 to T3.8)
- [ ] Create, edit, deactivate and reset users (T3.10, T3.11)

**Accepted when**

- [ ] A new user's menu matches their role
- [ ] Opening a forbidden page by its address is refused
- [ ] Calling a forbidden action directly is refused
- [ ] A user cannot grant a permission they do not hold
- [ ] The last active Org Admin cannot be removed or deactivated
- [ ] A user cannot be saved without department, designation and base pay
- [ ] An email outside the org's domain is refused
- [ ] Circular management is refused
- [ ] A raise leaves earlier salary records unchanged
- [ ] A user without `salary.view` cannot see another person's salary anywhere
- [ ] Salary and role changes appear in the audit log

## Phase 4: Leave

**Delivered**

- [ ] Leave types, holidays and balances (T4.1 to T4.3)
- [ ] Apply, approvals inbox and "My leave" (T4.4, T4.6, T4.9)

**Accepted when**

- [ ] A two-level request needs both approvals, in order
- [ ] A manager sees only their own group's requests
- [ ] Nobody can approve their own leave
- [ ] A request with no available approver reaches someone with `leave.decide_any`
- [ ] Weekends and holidays are not counted
- [ ] Half days are counted as 0.5
- [ ] Overlapping requests are refused
- [ ] Balances change on approval and return on cancellation
- [ ] Rejected, over-allowance and still-pending leave is flagged

## Phase 5: Payroll

**Delivered**

- [ ] Draft, review, approve, export and paid steps (T5.6 to T5.13)
- [ ] "My payslips" (T5.12)

**Accepted when**

- [ ] The worked example gives net pay of 49,333.33
- [ ] Waiving one of its two flagged days gives 51,266.67
- [ ] Every hand-calculated test case matches to the smallest currency unit
- [ ] Approved paid leave within allowance causes no deduction
- [ ] Approved unpaid leave is deducted without a flag
- [ ] Every reduced or waived deduction has a reason and a named user
- [ ] Recalculating a draft keeps the reviewer's decisions
- [ ] A second run for the same month is refused
- [ ] Net pay below zero blocks approval
- [ ] A locked payslip cannot change, even after a salary change
- [ ] Leave decided after locking appears in the next month
- [ ] Joiners and leavers are paid only for days employed
- [ ] Employees see only their own payslips, and only after locking
- [ ] The CSV total equals the run total

## Phase 6: Launch

**Delivered**

- [ ] Audit log screen, email notices and dashboards (T6.1 to T6.3)
- [ ] Production on a paid Supabase plan (T6.4)

**Accepted when**

- [ ] A backup has been restored and checked
- [ ] Security review has no open high-severity findings
- [ ] Error reports contain no salary or personal data
- [ ] Main screens work on a phone and by keyboard
- [ ] The pilot org's parallel month matches its current payroll, or every difference is explained
- [ ] The pilot org's admin signs off
