#!/bin/bash
# Runs the Next.js web server and the LiveKit agent worker as sibling processes
# inside one container, so a single free Render web service can host both.
set -e

echo "Syncing database schema..."
npx prisma db push --skip-generate --accept-data-loss

node dist-agent/worker.mjs start &
WORKER_PID=$!

npm start &
WEB_PID=$!

trap 'kill -TERM "$WORKER_PID" "$WEB_PID" 2>/dev/null' TERM INT

wait -n "$WORKER_PID" "$WEB_PID"
EXIT_CODE=$?
kill "$WORKER_PID" "$WEB_PID" 2>/dev/null
exit "$EXIT_CODE"
