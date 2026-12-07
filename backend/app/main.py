"""Entry point FastAPI Demetra: CORS, lifespan (MQTT + scheduler cuaca), frontend statis."""
import asyncio
import os
from contextlib import asynccontextmanager
from pathlib import Path

from fastapi import FastAPI, HTTPException, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse

from . import db, mqtt, weather
from .api import router, ws_endpoint
from .state import state

BACKEND_DIR = Path(__file__).resolve().parent.parent
REPO_DIR = BACKEND_DIR.parent
DIST_DIR = Path(os.environ.get("FRONTEND_DIST", REPO_DIR / "Frontend" / "dist"))
INDEX_FILE = DIST_DIR / "index.html"


@asynccontextmanager
async def lifespan(app: FastAPI):
    db.connect()
    await state.load_config()
    mqtt.start()
    task = asyncio.create_task(weather.scheduler())
    try:
        yield
    finally:
        task.cancel()
        mqtt.stop()


app = FastAPI(title="Demetra AWD Backend", version="1.0.0", lifespan=lifespan)
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],  # shortcut: dev only, tanpa login multi-user (PRD §2)
    allow_methods=["*"],
    allow_headers=["*"],
)
app.include_router(router)
app.add_api_websocket_route("/ws", ws_endpoint)  # frontend connect ke /ws, bukan /api/ws


@app.get("/", response_model=None)
async def root() -> FileResponse | dict:
    if INDEX_FILE.is_file():
        return FileResponse(INDEX_FILE)
    return {"name": "Demetra AWD Backend", "docs": "/docs", "api": "/api"}


@app.get("/{full_path:path}", response_model=None)
async def serve_frontend(full_path: str, request: Request):
    # API, docs, dan WebSocket tidak pernah jatuh ke SPA.
    if (
        full_path == "api"
        or full_path.startswith("api/")
        or full_path in ("docs", "redoc", "openapi.json", "ws")
        or request.method != "GET"
    ):
        raise HTTPException(status_code=404, detail="Not Found")
    candidate = (DIST_DIR / full_path).resolve()
    if candidate.is_file() and candidate.is_relative_to(DIST_DIR.resolve()):
        return FileResponse(candidate)
    if INDEX_FILE.is_file():
        return FileResponse(INDEX_FILE)
    raise HTTPException(status_code=404, detail="Not Found")