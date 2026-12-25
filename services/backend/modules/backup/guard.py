"""One backup job at a time, and no other request while data is replaced."""

from __future__ import annotations

import json
import threading
from contextlib import contextmanager

from modules import backup as messages
from modules.backup import BackupError

_job = threading.Lock()
_replacing = threading.Event()

RESTORING = "HoppyBrew is restoring a backup. Try again in a moment."


@contextmanager
def one_job():
    if not _job.acquire(blocking=False):
        raise BackupError(messages.BUSY, 409)
    try:
        yield
    finally:
        _job.release()


@contextmanager
def replacing_data():
    _replacing.set()
    try:
        yield
    finally:
        _replacing.clear()


class RestoreGate:
    """503 for the API while a restore runs: a reading or an edit that arrives
    meanwhile would land in data it does not belong to. ``/health`` stays up."""

    def __init__(self, app):
        self.app = app

    async def __call__(self, scope, receive, send):
        if (
            scope["type"] != "http"
            or not _replacing.is_set()
            or not scope.get("path", "").startswith("/api/")
        ):
            await self.app(scope, receive, send)
            return
        body = json.dumps({"detail": RESTORING}).encode()
        await send({
            "type": "http.response.start",
            "status": 503,
            "headers": [
                (b"content-type", b"application/json"),
                (b"content-length", str(len(body)).encode()),
                (b"retry-after", b"10"),
            ],
        })
        await send({"type": "http.response.body", "body": body})
