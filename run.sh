#!/usr/bin/env bash
# Satu perintah untuk menjalankan backend FastAPI + frontend Vite Demetra.
# Pakai: ./run.sh [dev|install|test]
set -euo pipefail
cd "$(dirname "$0")"

PY=backend/.venv/bin/python
FE=Frontend
MODE="${1:-dev}"

install_deps() {
  if [ ! -x "$PY" ]; then
    python3 -m venv backend/.venv
    backend/.venv/bin/pip install -q -r backend/requirements.txt
  fi
  [ -d "$FE/node_modules" ] || (cd "$FE" && npm install)
  # frontend bicara ke backend, bukan mockClient
  printf 'VITE_USE_MOCK=false\nVITE_API_URL=http://localhost:8000\nVITE_WS_URL=\n' > "$FE/.env.local"
}

case "$MODE" in
  install) install_deps; echo "deps siap"; exit 0 ;;
  test)
    install_deps
    (cd backend && "$PY" -m tests.smoke)
    exit 0 ;;
esac

install_deps
# cek port 8000 bebas (instance lama bikin bind gagal)
if curl -sf -m 2 -o /dev/null localhost:8000/api/health; then
  echo "port 8000 sudah dipakai, hentikan proses lama dulu"; exit 1
fi
"$PY" backend/run.py > /tmp/demetra-backend.log 2>&1 & BE=$!
trap 'kill $BE 2>/dev/null || true' EXIT INT TERM
for _ in $(seq 1 20); do
  curl -sf -m 2 -o /dev/null localhost:8000/api/health && break
  sleep 1
done
curl -sf -m 2 -o /dev/null localhost:8000/api/health || { echo "backend gagal start (lihat /tmp/demetra-backend.log)"; exit 1; }
echo "backend :8000 siap, frontend :3000"
(cd "$FE" && npm run dev) & FE_PID=$!
wait $FE_PID