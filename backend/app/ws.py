"""WebSocket broadcast manager untuk /ws."""
import asyncio
import json


class WebSocketManager:
    def __init__(self) -> None:
        self.clients: set = set()
        self._lock = asyncio.Lock()

    async def connect(self, ws) -> None:
        # shortcut: dev, tanpa origin check (PRD §2 tidak memakai multi-user)
        await ws.accept()
        async with self._lock:
            self.clients.add(ws)

    async def disconnect(self, ws) -> None:
        async with self._lock:
            self.clients.discard(ws)

    async def broadcast(self, payload: dict) -> None:
        text = json.dumps(payload, ensure_ascii=False)
        async with self._lock:
            targets = list(self.clients)
        for ws in targets:
            try:
                await ws.send_text(text)
            except Exception:
                await self.disconnect(ws)


manager = WebSocketManager()