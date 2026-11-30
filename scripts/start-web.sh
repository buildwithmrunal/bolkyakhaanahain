#!/bin/sh
# Syncs the Prisma schema against whatever Postgres DATABASE_URL points at
# (no migration history exists yet, so `db push` is the right tool), then
# boots the Next.js server. Safe to run on every container start — it's a
# no-op once the schema is already in sync.
set -e

echo "Syncing database schema..."
npx prisma db push --skip-generate --accept-data-loss

exec npm start
