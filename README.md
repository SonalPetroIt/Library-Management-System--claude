# Library Management System (LMS)

A production-ready, web-based Library Management System that automates the full lifecycle
of a physical book — acquisition & cataloguing, issue/return/renewal/reservation, member
requests for new titles, overdue & fine handling, and manual/automatic archival.

Built from **Business Requirements Document v2.0** (April 2026). Every functional and
non-functional requirement is traced in [`docs/REQUIREMENTS.md`](docs/REQUIREMENTS.md), and
all judgement calls are recorded in [`docs/ASSUMPTIONS.md`](docs/ASSUMPTIONS.md).

---

## Tech stack

| Layer            | Technology                                                        |
|------------------|-------------------------------------------------------------------|
| Backend          | Node.js 20, TypeScript, Express                                   |
| ORM / DB         | Prisma, PostgreSQL 16                                             |
| Auth             | JWT (access + refresh), bcrypt, role-based access control        |
| Validation       | Zod (request-body + query schemas)                               |
| Scheduling       | node-cron (daily archive job, overdue/reminder job)              |
| Notifications    | Pluggable Email/SMS gateway abstraction (console adapter by default) |
| Frontend         | React 18, TypeScript, Vite, React Router, TanStack Query, Tailwind CSS |
| Tests            | Vitest + Supertest (backend)                                     |
| Packaging        | Docker + docker-compose                                          |

## Architecture

```
                 ┌──────────────────────────────────────────────┐
                 │                React SPA (Vite)               │
                 │  Auth · Catalogue · Transactions · Requests   │
                 │        Archive · Reports · Admin              │
                 └───────────────────────┬──────────────────────┘
                                         │  HTTPS / JWT
                 ┌───────────────────────▼──────────────────────┐
                 │              Express API (layered)            │
                 │  routes → controllers → services → Prisma     │
                 │  middleware: auth · rbac · validation ·       │
                 │              error-handler · audit · rate-limit│
                 │  cross-cutting: audit-log · notifications      │
                 │  jobs: archive-job · overdue-job (node-cron)   │
                 └───────────────────────┬──────────────────────┘
                                         │
                 ┌───────────────────────▼──────────────────────┐
                 │                 PostgreSQL 16                  │
                 └──────────────────────────────────────────────┘
```

The backend follows a **modular, layered architecture**. Each domain (books, members,
transactions, reservations, requests, archive, reports, auth, users) is a self-contained
module with `*.routes.ts`, `*.controller.ts`, `*.service.ts`, and `*.schema.ts`. Business
rules live in the service layer; controllers are thin; validation happens at the edge.

## Quick start (Docker — recommended)

```bash
cp .env.example .env          # adjust secrets for production
docker compose up --build     # starts postgres + api + web
# api  → http://localhost:4000/api  (health: /api/health)
# web  → http://localhost:5173
```

On first boot the API runs migrations and seeds demo data (see credentials below).

## Quick start (local, without Docker)

Prerequisites: Node 20+, a running PostgreSQL 16 instance.

```bash
# 1. Backend
cd backend
cp ../.env.example .env        # set DATABASE_URL to your postgres
npm install
npm run prisma:migrate         # create schema
npm run seed                   # demo data
npm run dev                    # http://localhost:4000

# 2. Frontend (new terminal)
cd frontend
npm install
npm run dev                    # http://localhost:5173
```

## Demo credentials (created by the seed)

| Role      | Email                    | Password        |
|-----------|--------------------------|-----------------|
| Admin     | admin@library.test       | Admin@12345     |
| Librarian | librarian@library.test   | Librarian@12345 |
| Member    | member@library.test      | Member@12345    |

## Documentation

- [`docs/REQUIREMENTS.md`](docs/REQUIREMENTS.md) — requirement-by-requirement traceability matrix.
- [`docs/ASSUMPTIONS.md`](docs/ASSUMPTIONS.md) — every assumption made to resolve BRD gaps/ambiguities.
- [`docs/API.md`](docs/API.md) — REST API reference.
- [`docs/DEPLOYMENT.md`](docs/DEPLOYMENT.md) — production deployment & operations guide.

## Testing

```bash
cd backend && npm test        # unit + integration tests (business rules, auth, fines)
```

## Project layout

```
LibraryManagement/
├── backend/                 # Express + Prisma API
│   ├── prisma/              # schema, migrations, seed
│   └── src/
│       ├── config/          # env, constants, business rules
│       ├── lib/             # prisma client, logger, errors, ids
│       ├── middleware/      # auth, rbac, validation, error, audit
│       ├── modules/         # auth, users, members, books, transactions,
│       │                    # reservations, requests, archive, reports,
│       │                    # notifications, audit, config
│       ├── jobs/            # archive + overdue cron jobs
│       ├── app.ts           # express app wiring
│       └── server.ts        # bootstrap
├── frontend/                # React SPA
├── docs/                    # requirements, assumptions, API, deployment
└── docker-compose.yml
```

## License

Internal project delivered against the LMS BRD v2.0. See `docs/` for scope.
