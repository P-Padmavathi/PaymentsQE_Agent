#!/usr/bin/env bash

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

echo "=== Sample Agent — Stop ==="

kill_pid_file() {
  local pid_file="$1"
  local name="$2"
  if [ -f "$pid_file" ]; then
    PID=$(cat "$pid_file")
    if kill -0 "$PID" 2>/dev/null; then
      kill "$PID" && echo "  Stopped $name (PID $PID)"
    else
      echo "  $name (PID $PID) was already stopped"
    fi
    rm -f "$pid_file"
  fi
}

kill_pid_file "$SCRIPT_DIR/.backend.pid" "Backend"
kill_pid_file "$SCRIPT_DIR/.frontend.pid" "Frontend"

# Also kill by port as a safety net
if lsof -ti:8020 &>/dev/null; then
  lsof -ti:8020 | xargs kill -9 2>/dev/null && echo "  Killed remaining process on :8020"
fi
if lsof -ti:5180 &>/dev/null; then
  lsof -ti:5180 | xargs kill -9 2>/dev/null && echo "  Killed remaining process on :5180"
fi

echo ""
echo "  Done."
