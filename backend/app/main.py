"""Entry point FastAPI Demetra: CORS, lifespan (MQTT + scheduler cuaca)."""
import asyncio
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from . import db, mqtt, weather
from .api import router, ws_endpoint
from .state import state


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


@app.get("/")
async def root() -> dict:
    return {"name": "Demetra AWD Backend", "docs": "/docs", "api": "/api"}