#!/bin/bash
# Runs the Next.js web server and the LiveKit agent worker as sibling processes
# inside one container, so a single free Render web service can host both.
#
# The web server is the only process that determines container health: if the
# voice agent worker crashes (cold-start timeout, OpenAI error, OOM, etc.) it
# restarts itself in a loop instead of taking the whole site down with it.
set -e

echo "Syncing database schema..."
npx prisma db push --skip-generate --accept-data-loss

# Split the Standard plan's 2048MB between both processes via V8 heap caps, so a
# leak/spike in one doesn't take down the whole container with an OOM kill.
# Heap caps intentionally leave ~768MB unclaimed for OS/Node overhead and the
# native WebRTC/audio memory the agent worker uses outside the V8 heap.

(
  while true; do
    NODE_OPTIONS="--max-old-space-size=512" node dist-agent/worker.mjs start || echo "[agent worker] exited with code $?, restarting in 3s..."
    sleep 3
  done
) &
WORKER_LOOP_PID=$!

NODE_OPTIONS="--max-old-space-size=768" npm start &
WEB_PID=$!

trap 'kill -TERM "$WORKER_LOOP_PID" "$WEB_PID" 2>/dev/null' TERM INT

wait "$WEB_PID"
EXIT_CODE=$?
kill "$WORKER_LOOP_PID" 2>/dev/null
exit "$EXIT_CODE"
