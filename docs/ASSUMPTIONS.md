# Assumptions & Design Decisions

The BRD is detailed but, like any BRD, leaves gaps and ambiguities that a competent
engineering team must resolve to ship. This document records every material assumption.
None of these were judged "critical blockers", so — per the brief — we proceeded with
sensible, industry-standard defaults rather than pausing for clarification. All numeric
thresholds are **configurable** (stored in `SystemConfig` / `MembershipType`) so business
users can change them without code changes, satisfying the BRD's repeated "(configurable)".

## Data model

| # | Ambiguity in BRD | Assumption / Decision |
|---|------------------|------------------------|
| A1 | The Book Master uses **copy counts** (`Number of Copies`, `Available Copies`) yet `Status` lists per-copy states (`Issued`, `Reserved`). A pure copy-count model and a per-copy model are mutually inconsistent. | We model **Book as a title-level record with copy counts** (faithful to the master-field table and to issue/return decrementing `Available Copies`). Book-level `Status` is therefore `ACTIVE / ARCHIVED / LOST / DAMAGED / PENDING_APPROVAL / REJECTED`. "Issued"/"Reserved" are **derived** from `availableCopies` and reservation rows, not stored as book status. Availability is `availableCopies > 0`. |
| A2 | Members log in by email, but the Member master and staff roles are separate concepts. | We split **authentication (`User`)** from **member profile (`Member`)**. Every login is a `User` with a role; a Member row is linked 1:1 to a `User`. Librarians/Admins are `User`s without a Member row. |
| A3 | ID formats given as examples (`BK-00001`, `MEM-00001`, `REQ-00001`). Transaction ID format unspecified. | Human-readable codes generated as `PREFIX-00001` from a monotonic per-entity counter: `BK-`, `MEM-`, `REQ-`, `TXN-`, `RSV-`. Integer surrogate PKs are used internally. |
| A4 | "Comma-separated list of authors". | Stored as a single string exactly as specified; searchable via `contains`. (A normalized author table is out of scope for Phase 1.) |
| A5 | Fine, damage charge, lost-book penalty stored where? | Fine and charge fields live on the `IssueTransaction`; each collection is also written to a `Payment` row for the fine-collection report. |

## Authentication, roles & security

| # | Topic | Assumption |
|---|-------|------------|
| A6 | Guest role. | Guests are unauthenticated users. Catalogue search/detail endpoints are public (read-only, archived books hidden); everything else requires a JWT. |
| A7 | Password policy. | Min 8 chars, at least one upper, one lower, one digit, one symbol. bcrypt (cost 12). |
| A8 | Session timeout "15 minutes of inactivity" (NFR). | JWT **access token TTL = 15 min**; a refresh token (7 days) allows silent renewal while active. Idle >15 min ⇒ access token expires ⇒ re-auth. |
| A9 | Optional SSO / identity provider (dependency). | Out of scope Phase 1; auth is local (email + password). The auth module is isolated so an OIDC adapter can be added later. |
| A10 | "encrypted passwords". | Interpreted as **hashed** (bcrypt), the correct practice; passwords are never reversibly encrypted. |

## Business rules & workflows

| # | Topic | Assumption |
|---|-------|------------|
| A11 | Borrow limit "5 (configurable per membership type)". | Defaults: Student 5 / Faculty 10 / Public 5 / Premium 10. Stored in `MembershipType`. |
| A12 | Loan period: 14 days standard, Faculty 30 (BR-02). | Defaults: Student 14 / Faculty 30 / Public 14 / Premium 21. Configurable. |
| A13 | Overdue fine "per day … configurable rate" (BR-04). | Default ₹5/day, charged from the day **after** due date. `fineRatePerDay` in config. |
| A14 | Outstanding-fine threshold that blocks issuing (BR-05). | Default ₹100 per membership type (`fineThreshold`). Approve is disabled server-side, not just UI. |
| A15 | Lost-book charge = price + penalty % (BR-06). | Default penalty 10% of price. If price is null, a configurable flat default (₹500) applies. Damage charge default ₹100 (configurable). |
| A16 | Renewals "up to 2 times" (BR-03). | Default `maxRenewals = 2`; blocked if another member holds an active reservation. |
| A17 | Archive age "10 years from Acquisition Date" (BR-07). | Default `archiveAgeYears = 10`, configurable; validated `> 0` on save (E3). |
| A18 | Overdue auto-suspension "e.g. 30 days" (§8.10). | Default `overdueSuspensionDays = 30`, configurable. Suspension blocks new issues until resolved. |
| A19 | Reminder cadence (§8.10, Notifications). | Due-date reminder 3 days before; overdue reminders on days 1, 7, 14 past due — driven by the daily overdue job. |
| A20 | Reservation priority / "higher priority" member. | Modeled as a **FIFO queue** per book (`queuePosition`). "Higher priority" = earlier position. When a copy becomes available the front-of-queue reservation is marked `AVAILABLE` and held for a configurable window (default 3 days) before expiring to the next member. |
| A21 | Book request "high-value" threshold (BR-15, §9.9). | Default per-request cost threshold ₹2000 (`requestCostThreshold`). Requests above it require Admin approval after Librarian approval. `estimatedCost` is entered by the reviewing librarian. |
| A22 | Max open book requests "e.g. 5" (BR-14). | Default `maxOpenRequests = 5`, configurable. |
| A23 | Duplicate request handling (BR-16). | On submit we fuzzy-match by normalized title (+author). An existing open request ⇒ member is offered **upvote** instead; upvotes recorded in `BookRequestVote` and surfaced as demand. |
| A24 | "Add Book approval" toggle (§7.5 step 9, A3). | `bookAddApprovalRequired` config flag (default **false**). When true, new books are `PENDING_APPROVAL`, hidden from members, and require Admin approve/reject. |
| A25 | Bulk upload template (A2). | CSV template with the Book master columns; server validates row-by-row and returns a downloadable per-row error report. |
| A26 | Return of a Lost book. | If condition = `LOST`, `availableCopies` is **not** incremented and `numberOfCopies` is decremented by 1; the copy is charged to the member. |

## Non-functional & operational

| # | Topic | Assumption |
|---|-------|------------|
| A27 | Notifications: real Email/SMS gateway (dependency). | Not provisioned in this environment. We ship a **provider abstraction** (`NotificationChannel`) with a console/DB-logging adapter by default; SMTP (nodemailer) and SMS (Twilio-shaped) adapters are stubbed and swapped via env. Every notification is persisted for the audit trail and reports regardless of delivery. |
| A28 | Performance: search <2s over 1M rows. | Indexes on ISBN, title, category, status, acquisitionDate, and transaction/member foreign keys; pagination enforced (max page size 100); full-text search via Postgres `pg_trgm`-style `ILIKE` + indexed columns (documented path to a dedicated search engine for >1M). |
| A29 | Availability 99.5%, RPO 24h / RTO 4h backup. | Delivered as operational guidance (`docs/DEPLOYMENT.md`): managed Postgres with daily automated backups + PITR; stateless API behind a load balancer. Not enforced in code. |
| A30 | WCAG 2.1 AA. | Frontend uses semantic HTML, labeled form controls, keyboard-navigable components, and sufficient color contrast. Full audit is a separate QA activity. |
| A31 | Cover image storage. | Stored on local disk under `/uploads` in Phase 1 (behind a `StorageProvider` abstraction so S3 can replace it). JPG/PNG, size limit configurable (default 2 MB). |
| A32 | Currency. | ₹ (INR) per BRD examples; a `currency` config value drives formatting. |
| A33 | Reports export. | Reports are JSON API endpoints with a CSV export option; scheduled report emailing (daily archive report) is handled by the jobs. |
| A34 | Time zone. | Server runs in UTC; "daily 02:00" archive job time and display TZ are configurable (`APP_TIMEZONE`, default `Asia/Kolkata`). |

## Explicitly out of scope (per BRD §4.2)

Payment gateway, e-books/digital lending, external library-network/inter-library loans,
full procurement/PO module (requests hand off via exported PR summary), native mobile apps.
Offline transaction queuing (§8.11 E3) is noted as Phase 2 and not implemented.
