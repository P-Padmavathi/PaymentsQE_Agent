#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

echo "=== Sample Agent — Dev ==="
echo ""

# ── Backend ───────────────────────────────────────────────────────────────────
echo "→ Starting backend on http://localhost:8020 ..."
cd "$SCRIPT_DIR/backend"

if [ ! -d ".venv" ]; then
  echo "  ERROR: .venv not found. Run ./install.sh first."
  exit 1
fi

source .venv/bin/activate
uvicorn main:app --host 0.0.0.0 --port 8020 --reload &
BACKEND_PID=$!
deactivate

echo "  Backend PID: $BACKEND_PID"
echo "$BACKEND_PID" > "$SCRIPT_DIR/.backend.pid"

# ── Frontend ──────────────────────────────────────────────────────────────────
echo ""
echo "→ Starting frontend on http://localhost:5180 ..."
cd "$SCRIPT_DIR/frontend"

if [ ! -d "node_modules" ]; then
  echo "  ERROR: node_modules not found. Run ./install.sh first."
  kill "$BACKEND_PID" 2>/dev/null || true
  exit 1
fi

npm run dev &
FRONTEND_PID=$!
echo "  Frontend PID: $FRONTEND_PID"
echo "$FRONTEND_PID" > "$SCRIPT_DIR/.frontend.pid"

echo ""
echo "=== Both servers running ==="
echo ""
echo "  Frontend: http://localhost:5180"
echo "  Backend:  http://localhost:8020"
echo "  API docs: http://localhost:8020/docs"
echo ""
echo "  Press Ctrl+C or run ./kill.sh to stop."

wait
