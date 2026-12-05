# Backend Demetra (FastAPI + SQLite + MQTT)

Backend untuk Frontend React/Vite Demetra. Kontrak: `Frontend/docs/KONTRAK-API.md`, PRD `READ.md`.

## Jalankan

```bash
cd backend
python3 -m venv .venv
.venv/bin/pip install -r requirements.txt
cp .env.example .env      # sesuaikan CONTROL_PASSWORD / MQTT
.venv/bin/python run.py   # http://localhost:8000 (docs di /docs)
```

Frontend: set `VITE_USE_MOCK=false` dan `VITE_API_URL=http://localhost:8000` di `Frontend/.env.local`.

## Test

```bash
.venv/bin/python -m tests.smoke   # SMOKE OK
```

## Catatan

- Tanpa broker MQTT backend tetap jalan; perintah ditandai `ack_status: pending`.
- `PUT /api/settings` menyimpan lokal dan menandai `pending_device_sync` karena firmware belum punya handler `set_config` (PRD §16).
- `POST /api/command` wajib `Authorization: Bearer <token>` dari `POST /api/auth/login` (password dari env `CONTROL_PASSWORD`).