#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

echo "=== Sample Agent — Install ==="

# ── Backend ───────────────────────────────────────────────────────────────────
echo ""
echo "→ Setting up Python backend..."
cd "$SCRIPT_DIR/backend"

if [ ! -d ".venv" ]; then
  echo "  Creating virtual environment..."
  python3 -m venv .venv
fi

source .venv/bin/activate
pip install --quiet --upgrade pip
pip install --quiet -r requirements.txt
deactivate

if [ ! -f ".env" ]; then
  cp .env.example .env
  echo "  Created backend/.env from .env.example"
fi

echo "  Backend ready."

# ── Frontend ──────────────────────────────────────────────────────────────────
echo ""
echo "→ Installing frontend dependencies..."
cd "$SCRIPT_DIR/frontend"
npm install

echo ""
echo "=== Install complete! ==="
echo ""
echo "  Run: ./dev.sh      — start both servers"
echo "  Run: ./kill.sh     — stop both servers"
echo ""
echo "  Frontend: http://localhost:5180"
echo "  Backend:  http://localhost:8020"
