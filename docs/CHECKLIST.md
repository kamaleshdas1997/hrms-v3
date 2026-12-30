# HRMS checklist

Tick an item only after seeing it work. A phase is done when all its boxes are ticked. Task IDs refer to [TASKS.md](TASKS.md).

## Decisions to confirm

- [x] What "manager group" means (confirmed: managers sit in groups with their own manager)
- [x] Whether an employee can be in several groups (confirmed: one)
- [ ] Approval levels for the first orgs (assumed: one, adjustable per leave type)
- [ ] Country payroll rules (assumed: none, entered as ordinary components)
- [ ] Leave deducted from gross or base pay (assumed: gross, by calendar days)
- [ ] Second person to approve payroll (assumed: optional)

## Phase 1: Foundation

**Delivered**

- [ ] App runs locally and on a deployed preview (T1.1)
- [ ] Data API is off in both Supabase projects (T1.2)
- [x] `platform` schema is in place (T1.5)
- [x] One command migrates every org schema (T1.4)

**Accepted when**

- [x] Two test orgs exist with identical tables and separate data
- [x] A test acting as org A gets an error when it reads org B
- [x] A query with no org set returns an error, not data
- [x] A migration that fails on one org leaves that org unchanged, and a rerun finishes the job
- [x] Isolation tests, lint and type checks run on every change
- [x] No secret key reaches the browser

## Phase 2: Onboarding

**Delivered**

- [x] Super admin login with two-factor (T2.1)
- [x] Org list, onboarding form and org detail (T2.2, T2.3, T2.7)

**Accepted when**

- [x] Onboarding an org shows a working `admin@domain` login
- [x] The one-time password cannot be seen again after leaving the page
- [x] The one-time password is absent from the app's tables and logs
- [x] No other page opens until the new password is set
- [x] A one-time password older than 72 hours is refused
- [x] A duplicate domain is refused
- [x] A failure partway through leaves no org, schema or login behind
- [x] A suspended org is blocked on its next request
- [x] An org admin cannot open any super admin page

## Phase 3: Roles and people

**Delivered**

- [x] Roles, departments, designations, groups and salary components (T3.3, T3.6 to T3.8)
- [x] Create, edit, deactivate and reset users (T3.10, T3.11)

**Accepted when**

- [x] A new user's menu matches their role
- [x] Opening a forbidden page by its address is refused
- [x] Calling a forbidden action directly is refused
- [x] A user cannot grant a permission they do not hold
- [x] The last active Org Admin cannot be removed or deactivated
- [x] A user cannot be saved without department, designation and base pay
- [x] An email outside the org's domain is refused
- [x] Circular management is refused
- [x] A raise leaves earlier salary records unchanged
- [x] A user without `salary.view` cannot see another person's salary anywhere
- [x] Salary and role changes appear in the audit log

## Phase 4: Leave

**Delivered**

- [x] Leave types, holidays and balances (T4.1 to T4.3)
- [x] Apply, approvals inbox and "My leave" (T4.4, T4.6, T4.9)

**Accepted when**

- [x] A two-level request needs both approvals, in order
- [x] A manager sees only their own group's requests
- [x] Nobody can approve their own leave
- [x] A request with no available approver reaches someone with `leave.decide_any`
- [x] Weekends and holidays are not counted
- [x] Half days are counted as 0.5
- [x] Overlapping requests are refused
- [x] Balances change on approval and return on cancellation
- [x] Rejected, over-allowance and still-pending leave is flagged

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
