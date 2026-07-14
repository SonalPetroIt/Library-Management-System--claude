# Requirements Traceability Matrix

Maps every BRD requirement to where it is implemented. `✓` = implemented, `◐` = partial /
operational (delivered as config or ops guidance), `Phase 2` = deferred per BRD.

## Functional — Roles & Access (BRD §5)

| Req | Where |
|-----|-------|
| Admin full access (users, roles, config, fine/archive rules, approvals, reports) | `middleware/rbac.ts`, `modules/users`, `modules/config`, all admin routes | ✓ |
| Librarian (books, issue/return/renew, approve/reject, reservations, fines, manual archive, reports) | `modules/books`, `modules/transactions`, `modules/reservations`, `modules/archive` | ✓ |
| Member (search, view, reserve, request, own history, renew) | member-scoped routes + `requireSelfOrStaff` guard | ✓ |
| Guest (search & availability only) | public catalogue routes (`GET /books`, `/books/:id`) | ✓ |

## Functional — Data fields (BRD §6)

| Req | Where |
|-----|-------|
| Book Master fields (§6.1) incl. auto Book ID, auto Available Copies, auto Status | `prisma/schema.prisma` model `Book`; codes in `lib/ids.ts` | ✓ |
| Member Master fields (§6.2) incl. auto Member ID, auto Status | model `Member` | ✓ |
| Book Request fields (§6.3) incl. conditional Reviewer Comments | model `BookRequest` + `requests.schema.ts` | ✓ |

## Functional — Workflow 1: Add Book (BRD §7)

| Req | Where |
|-----|-------|
| Add new book, mandatory-field validation, auto Book ID / Active / Available=Copies, Added By/On | `books.service.ts#createBook` | ✓ |
| ISBN lookup pre-fill; A1 add-copies to existing (increment counts, lock metadata) | `books.service.ts#addCopies`, `GET /books/lookup/:isbn` | ✓ |
| A2 Bulk CSV upload with per-row validation + error report | `books.service.ts#bulkUpload`, `POST /books/bulk` | ✓ |
| A3 Approval flow (Pending Approval → Active/Rejected, notify) | `books.service.ts#approveBook/rejectBook`, config `bookAddApprovalRequired` | ✓ |
| E1 missing fields / E2 invalid ISBN (10 or 13 digits) / E3 image size | Zod schema + `validateIsbn`, upload middleware | ✓ |
| Audit entry on add | `audit` middleware/service | ✓ |

## Functional — Workflow 2: Issue & Return (BRD §8)

| Req | Where |
|-----|-------|
| Member-initiated issue request (Pending Approval) | `transactions.service.ts#requestIssue` | ✓ |
| Librarian issue screen: member profile, issued count, outstanding fines | `GET /members/:id/summary` | ✓ |
| Eligibility checks (§8.6, all six) run automatically, summary of pass/fail | `transactions.service.ts#runEligibilityChecks` | ✓ |
| Approve: create Issue txn, due date, decrement Available Copies, notify | `#approveIssue` | ✓ |
| Reject sub-flow (§8.7): reason codes, mandatory comments for "Other", no decrement, notify, audit, dashboard counter | `#rejectIssue`, `requests`/dashboard | ✓ |
| Member appeal / resubmit creates new txn (§8.7.3) | `#requestIssue` (new row each time) | ✓ |
| Renewal (§8.8): count < limit, no competing reservation, extend due date | `#renewIssue` | ✓ |
| Return (§8.9): overdue days, fine calc, condition Good/Damaged/Lost, charges, payment mode+receipt, increment copies | `#returnBook` | ✓ |
| Overdue handling (§8.10): daily job, reminders day 1/7/14, auto-suspend > threshold | `jobs/overdue.job.ts` | ✓ |
| E1 reserve instead / E2 add member inline / E3 offline queue | ✓ / ✓ / Phase 2 |

## Functional — Workflow 3: Book Request (BRD §9)

| Req | Where |
|-----|-------|
| Submit request from "no results"; fields; duplicate & existing-catalogue detection | `requests.service.ts#createRequest` | ✓ |
| Upvote existing request instead of duplicate (BR-16) | `#voteRequest` | ✓ |
| Librarian review queue, Under Review, reviewer captured | `#startReview`, `GET /requests?status=` | ✓ |
| Approve → PR summary export/email; Mark Procured → launches Add Book | `#approveRequest`, `#markProcured` | ✓ |
| Reject sub-flow with reason + mandatory comments | `#rejectRequest` | ✓ |
| Escalate high-value to Admin (cost > threshold) → Approve/Reject/Send Back | `#approveRequest` routing + `#adminDecision` | ✓ |
| Cancel by member before Procured | `#cancelRequest` | ✓ |
| Max open requests limit (BR-14); status lifecycle (§9.12) | enforced in `#createRequest`; status enum | ✓ |

## Functional — Workflow 4: Archive (BRD §10)

| Req | Where |
|-----|-------|
| Automatic age-based archive (≥10y), daily scheduler, candidate build, skip issued/reserved | `jobs/archive.job.ts` | ✓ |
| Daily Archive Report emailed to Admin + Head Librarian | archive job + notifications | ✓ |
| Manual archive with reason, block if issued/reserved, "Other" needs notes | `archive.service.ts#archiveBook` | ✓ |
| Un-archive/restore (Admin only) with justification (BR-10) | `#restoreBook` | ✓ |
| Archived hidden from default search, visible via Archive filter (BR-09) | book query filters | ✓ |
| E1 blocked if issued / E2 batch retry+email / E3 config validation (age>0) | ✓ / ✓ / ✓ |

## Business Rules (BRD §11)

| Rule | Where |
|------|-------|
| BR-01 borrow limit (configurable/type) | `MembershipType.borrowLimit`, eligibility check | ✓ |
| BR-02 loan period 14/30 (config) | `MembershipType.loanPeriodDays` | ✓ |
| BR-03 renew ≤2, no competing reservation | `#renewIssue` | ✓ |
| BR-04 daily overdue fine from day after due | `fines.ts#calculateFine` | ✓ |
| BR-05 fine threshold blocks issue / disables approve | eligibility check (server-enforced) | ✓ |
| BR-06 lost = price + penalty % | `fines.ts#calculateLostCharge` | ✓ |
| BR-07 auto-archive 10y (config) | archive job | ✓ |
| BR-08 no archive if issued/reserved | archive service guard | ✓ |
| BR-09 archived not issuable, still searchable | eligibility + filters | ✓ |
| BR-10 only Admin restores | rbac on restore route | ✓ |
| BR-11 audit every transactional action | `audit.service.ts` invoked in all services | ✓ |
| BR-12 expiry suspends borrowing | eligibility check + member status | ✓ |
| BR-13 rejection needs reason; "Other"⇒comments | reject schemas (issue + request) | ✓ |
| BR-14 ≤5 open requests (config) | `#createRequest` | ✓ |
| BR-15 high-value needs Admin approval | request escalation | ✓ |
| BR-16 duplicate requests merged/upvote | `#createRequest` + votes | ✓ |

## Notifications (BRD §12)

All ten triggers implemented in `notifications.service.ts` and fired from the owning
services (issued, issue-rejected, due reminder, overdue 1/7/14, returned, reservation
available, request submitted, request status change, admin escalation, daily archive report,
account suspended). Channel per BRD (Email / Email+SMS). ✓ / ◐ (delivery via stub adapter — see A27)

## Reports (BRD §13)

All ten reports exposed under `modules/reports` (`GET /reports/...`): daily issue/return/
reject, overdue, fine collection (daily/monthly/yearly), most-issued (top N), member
activity, new acquisitions, book-requests by status/category/requester, top requested
titles, daily archive, inventory/stock by category/shelf/status. CSV export supported. ✓

## Non-Functional (BRD §14)

| NFR | Status |
|-----|--------|
| Performance (search <2s/1M, txn <3s) | ◐ indexes + pagination + query design (A28) |
| Availability ≥99.5% | ◐ ops guidance (A29) |
| Security (RBAC, encrypted pw, HTTPS, 15-min timeout) | ✓ RBAC+bcrypt+JWT 15m; HTTPS at proxy (A8/A10) |
| Usability (responsive, WCAG 2.1 AA) | ◐ responsive + accessible components (A30) |
| Scalability (100k members, 1M books) | ◐ stateless API + indexed schema (A28) |
| Backup & Recovery (RPO 24h/RTO 4h) | ◐ ops guidance (A29) |
| Auditability (CRUD/archive/reject with user, ts, old/new) | ✓ `AuditLog` old/new JSON |
