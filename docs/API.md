# API Reference

Base URL: `http://localhost:4000/api` · All responses are JSON. Authenticated
endpoints require `Authorization: Bearer <accessToken>` (obtained from `/auth/login`).
The refresh token is set as an httpOnly cookie and rotated via `/auth/refresh`.

Errors follow: `{ "error": { "code": "...", "message": "...", "details": ... } }`.
List endpoints return `{ data: [...], pagination: { page, pageSize, total, totalPages } }`
and accept `?page=&pageSize=` (pageSize capped at 100).

Roles: **A**=Admin, **L**=Librarian, **M**=Member, **G**=Guest (unauthenticated).

## Auth
| Method | Path | Roles | Description |
|--------|------|-------|-------------|
| POST | `/auth/login` | all | Email + password → access token + refresh cookie |
| POST | `/auth/register` | G | Self-register a member account |
| POST | `/auth/refresh` | cookie | Rotate tokens (silent renew) |
| POST | `/auth/logout` | any | Revoke refresh token |
| GET | `/auth/me` | any | Current user profile |
| POST | `/auth/change-password` | any | Change own password |

## Books / Catalogue (Workflow 1)
| Method | Path | Roles | Description |
|--------|------|-------|-------------|
| GET | `/books` | G/M/L/A | Search catalogue (`q, category, language, availableOnly, status, includeArchived, sort`) |
| GET | `/books/:id` | G/M/L/A | Book detail (non-active hidden from members) |
| GET | `/books/lookup/:isbn` | L/A | ISBN lookup for Add Book pre-fill (A1) |
| POST | `/books` | L/A | Add a new book (§7.5) |
| PATCH | `/books/:id` | L/A | Update metadata |
| POST | `/books/:id/copies` | L/A | Add copies to existing title (A1) |
| GET | `/books/bulk/template` | L/A | Download CSV template (A2) |
| POST | `/books/bulk` | L/A | Bulk CSV upload (multipart `file`) |
| POST | `/books/:id/approve` | A | Approve pending book (A3) |
| POST | `/books/:id/reject` | A | Reject pending book |

## Members
| Method | Path | Roles | Description |
|--------|------|-------|-------------|
| GET | `/members` | L/A | List / search members |
| POST | `/members` | L/A | Create a member (returns temp password) |
| GET | `/members/:id` | L/A | Member profile |
| GET | `/members/:id/summary` | L/A | Issue-screen summary: loans, fines, membership (§8.5) |
| PATCH | `/members/:id` | L/A | Update member |
| POST | `/members/:id/status` | L/A | Suspend / activate / expire |

## Transactions (Workflow 2)
| Method | Path | Roles | Description |
|--------|------|-------|-------------|
| GET | `/transactions/dashboard` | L/A | Circulation counters |
| GET | `/transactions` | M/L/A | List (members auto-scoped); filters `status, overdue, bookId, memberId` |
| GET | `/transactions/:id` | owner/L/A | Transaction detail |
| POST | `/transactions/request` | M/L/A | Create issue request (Pending Approval) |
| GET | `/transactions/:id/eligibility` | L/A | Run the six eligibility checks (§8.6) |
| POST | `/transactions/:id/approve` | L/A | Approve & issue (decrements copies) |
| POST | `/transactions/:id/reject` | L/A | Reject with reason (§8.7) |
| POST | `/transactions/:id/renew` | owner/L/A | Renew (§8.8) |
| POST | `/transactions/:id/return` | L/A | Return with condition + fine collection (§8.9) |

## Reservations
| Method | Path | Roles | Description |
|--------|------|-------|-------------|
| GET | `/reservations` | M/L/A | List (members auto-scoped) |
| POST | `/reservations` | M/L/A | Place a hold (FIFO queue) |
| POST | `/reservations/:id/cancel` | owner/L/A | Cancel |

## Book Requests (Workflow 3)
| Method | Path | Roles | Description |
|--------|------|-------|-------------|
| GET | `/requests` | M/L/A | List (members auto-scoped) |
| POST | `/requests` | M/L/A | Submit (dup detection → reserve/upvote) |
| GET | `/requests/:id` | owner/L/A | Detail |
| POST | `/requests/:id/vote` | M | Upvote existing request (BR-16) |
| POST | `/requests/:id/cancel` | owner/L/A | Cancel before procured |
| POST | `/requests/:id/review` | L/A | Move to Under Review |
| POST | `/requests/:id/approve` | L/A | Approve (escalates if > cost threshold) |
| POST | `/requests/:id/reject` | L/A | Reject with reason |
| GET | `/requests/:id/pr-summary` | L/A | Procurement Request summary |
| POST | `/requests/:id/procure` | L/A | Mark procured → Add Book |
| POST | `/requests/:id/admin-decision` | A | Approve/Reject/Send-back escalated request (§9.9) |

## Archive (Workflow 4)
| Method | Path | Roles | Description |
|--------|------|-------|-------------|
| GET | `/archive` | L/A | List archived books |
| POST | `/archive/books/:id/archive` | L/A | Manual archive (§10.5) |
| POST | `/archive/books/:id/restore` | A | Restore (§10.6, BR-10) |

## Reports (all L/A) — `?format=csv` for CSV export
`/reports/issue-return-reject` · `/overdue` · `/fine-collection?period=daily|monthly|yearly` ·
`/most-issued?topN=` · `/member-activity` · `/new-acquisitions` · `/book-requests` ·
`/top-requested` · `/archive` · `/inventory?groupBy=category|shelf|status`

## Config & Admin
| Method | Path | Roles | Description |
|--------|------|-------|-------------|
| GET | `/config/reference` | any | Dropdown reference lists |
| GET | `/config` | L/A | List system config |
| PATCH | `/config/:key` | A | Update a config value |
| PATCH | `/config/membership-types/:name` | A | Tune membership rules (BR-01/02/03/05) |
| GET | `/users` · POST · `/:id/role` · `/:id/active` | A | Staff user management |
| GET | `/audit` | L/A | Audit log (BR-11) |
| GET | `/notifications` | L/A | Notification log (§12) |
| POST | `/admin/jobs/archive/run` · `/overdue/run` | A | Manually trigger jobs |
