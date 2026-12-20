#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
PYTHON_BIN="${PYTHON_BIN:-python3}"

if ! command -v "$PYTHON_BIN" >/dev/null 2>&1; then
  PYTHON_BIN="python"
fi

echo "==> Seeding local demo SQLite database (idempotent)..."
(cd "$ROOT_DIR" && "$PYTHON_BIN" -m backend.seed)

cleanup() {
  echo ""
  echo "==> Shutting down demo servers..."
  if [[ -n "${BACKEND_PID:-}" ]]; then
    kill "$BACKEND_PID" 2>/dev/null || true
  fi
  if [[ -n "${FRONTEND_PID:-}" ]]; then
    kill "$FRONTEND_PID" 2>/dev/null || true
  fi
}
trap cleanup EXIT INT TERM

echo "==> Starting FastAPI backend on http://127.0.0.1:8000"
(cd "$ROOT_DIR" && "$PYTHON_BIN" -m uvicorn backend.main:app --host 127.0.0.1 --port 8000) &
BACKEND_PID=$!

echo "==> Starting Vite frontend on http://localhost:5173"
(cd "$ROOT_DIR/frontend" && pnpm run dev --host 127.0.0.1 --port 5173) &
FRONTEND_PID=$!

echo "==> Ready! Open http://localhost:5173 (Ctrl+C to stop)"
wait
