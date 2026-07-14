#!/bin/sh
set -e

echo "Waiting for database & applying migrations…"
npx prisma migrate deploy

echo "Seeding (idempotent)…"
tsx prisma/seed.ts || echo "Seed skipped or already applied"

echo "Starting API…"
exec node dist/server.js
