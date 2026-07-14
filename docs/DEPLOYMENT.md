# Deployment & Operations Guide

## 1. Local development

```bash
# Postgres via Docker (or use a local instance)
docker run -d --name lms-pg -e POSTGRES_USER=lms -e POSTGRES_PASSWORD=lms_password \
  -e POSTGRES_DB=lms -p 5432:5432 postgres:16-alpine

cd backend
cp ../.env.example .env
npm install
npm run prisma:migrate        # apply schema
npm run seed                  # demo data
npm run dev                   # API on :4000

cd ../frontend
cp .env.example .env
npm install
npm run dev                   # SPA on :5173
```

## 2. Docker Compose (full stack)

```bash
cp .env.example .env          # set JWT secrets & DB password for production
docker compose up --build
```

Services: `postgres` (5432), `api` (4000, runs `prisma migrate deploy` + seed on start),
`web` (5173 → nginx). Named volumes persist DB data and uploaded cover images.

## 3. Production checklist

**Secrets & config**
- [ ] Set strong random `JWT_ACCESS_SECRET` / `JWT_REFRESH_SECRET` (32+ bytes).
- [ ] Set a strong `POSTGRES_PASSWORD`; do not expose 5432 publicly.
- [ ] `CORS_ORIGIN` = your web origin; `VITE_API_URL` = public API URL.
- [ ] Terminate TLS at a reverse proxy / load balancer (NFR: HTTPS). The API sets
      `secure` cookies when `NODE_ENV=production`.

**Database**
- [ ] Use managed PostgreSQL (RDS/Cloud SQL) with automated daily backups and PITR
      to meet **RPO ≤ 24h / RTO ≤ 4h** (NFR §14). Test restores quarterly.
- [ ] Apply migrations with `prisma migrate deploy` in your release pipeline.

**Scaling & availability (NFR: 99.5%, 100k members / 1M books)**
- The API is **stateless** (JWT auth, no server session) → run ≥2 replicas behind a
  load balancer. Refresh tokens live in the DB; no sticky sessions required.
- Run the **scheduled jobs on exactly one instance** (set `ENABLE_JOBS=true` on a
  single worker / cron replica, `false` on the rest) to avoid duplicate archive/overdue runs.
- Schema is indexed for the hot paths (ISBN, title, category, status, due date, FKs).
  For catalogue search beyond ~1M rows, promote to Postgres full-text (`tsvector`) or a
  dedicated search service — see A28. Pagination is capped at 100 rows/page.

**Notifications (A27)**
- Set `NOTIFICATION_ADAPTER=smtp` and SMTP creds, or wire the SMS adapter, to enable real
  delivery. Every notification is persisted regardless, so reports/audit stay complete.

**Uploads (A31)**
- Cover images are stored on a mounted volume (`/app/uploads`). For multi-replica
  deployments, back this with object storage (S3) via the `StorageProvider` seam.

**Observability**
- Structured logs via pino (JSON in production). Ship to your log aggregator.
- Health check: `GET /api/health`. Wire it to the load-balancer probe.

## 4. Scheduled jobs

| Job | Default schedule | Purpose |
|-----|------------------|---------|
| Archive | `0 2 * * *` (02:00) | Auto-archive books ≥ threshold age; email daily report (§10.4) |
| Overdue | `0 6 * * *` (06:00) | Due reminders, overdue reminders (day 1/7/14), auto-suspension (§8.10) |

Cron expressions and timezone are configurable via `ARCHIVE_JOB_CRON`, `OVERDUE_JOB_CRON`,
`APP_TIMEZONE`. Both can be triggered manually from **Admin → Jobs** or `POST /api/admin/jobs/*/run`.

## 5. Backups & recovery

- **Automated**: managed Postgres daily snapshot + WAL archiving (PITR).
- **Manual**: `pg_dump -Fc lms > lms_$(date +%F).dump`; restore with `pg_restore`.
- Uploaded images: snapshot the `uploads` volume / S3 bucket versioning.
