"""Backup and restore from Settings, for an administrator (docs/backup.md)."""

import re
import uuid
from datetime import datetime, timezone
from pathlib import Path
from typing import Dict, List, Optional

from fastapi import APIRouter, Depends, HTTPException, Query, Request
from fastapi.responses import FileResponse
from pydantic import BaseModel, Field
from sqlalchemy import text
from sqlalchemy.orm import Session
from starlette.concurrency import run_in_threadpool

from auth import require_admin_if_auth_enabled
from config import settings
from database import get_db
from Database.Models.users import Users
from Database.Schemas.strict_input import WriteModel
from modules import backup as messages
from modules import install_state
from modules.backup import BackupError, archive, folder, guard, restore

router = APIRouter()

_ID = re.compile(r"[0-9a-f]{32}")


class UndoOffer(BaseModel):
    #: When the backup that was restored had been made.
    backup_from: datetime
    until: datetime


class BackupStatus(BaseModel):
    supported: bool
    last_backup_at: Optional[datetime] = None
    #: About how large a backup gets, in bytes.
    size: int = 0
    product_pictures_size: int = 0
    undo: Optional[UndoOffer] = None


class BackupRequest(WriteModel):
    product_pictures: bool = True


class ReadyBackup(BaseModel):
    id: str
    size: int


class UploadRequest(WriteModel):
    size: int = Field(gt=0)


class UploadState(BaseModel):
    id: str
    received: int


class BackupContents(BaseModel):
    created_at: datetime
    app_version: str
    product_pictures: bool
    contents: Dict[str, int]
    now: Dict[str, int]
    admins: List[str]
    #: Can the person asking sign in as an administrator afterwards?
    you_stay: bool


class RestoreResult(BaseModel):
    you_stay: bool


def _refusal(error: BackupError) -> HTTPException:
    return HTTPException(status_code=error.status, detail=error.detail)


def _postgres(db: Session):
    engine = db.get_bind()
    if engine.dialect.name != "postgresql":
        raise HTTPException(status_code=409, detail=messages.NOT_SUPPORTED)
    return engine


def _file(kind: str, name: str) -> Path:
    path = folder.work(kind, f"{name}.zip")
    if not _ID.fullmatch(name) or not path.is_file():
        raise HTTPException(status_code=404, detail=messages.UPLOAD_GONE)
    return path


def _check(path: Path) -> archive.Contents:
    contents = archive.read(path)
    if settings.AUTH_ENABLED and not contents.admins:
        raise BackupError(messages.NO_ADMIN)
    return contents


def _stays(user: Optional[Users], contents: archive.Contents) -> bool:
    return user is None or user.username in contents.admins


@router.get("/backup", response_model=BackupStatus, summary="Backups: how things stand")
def status(db: Session = Depends(get_db)):
    if db.get_bind().dialect.name != "postgresql":
        return BackupStatus(supported=False)
    sizes = {True: 0, False: 0}
    root = folder.uploads()
    for path in archive.uploaded_files(root):
        pictures = path.relative_to(root).parts[0] == archive.PRODUCT_PICTURES
        try:
            sizes[pictures] += path.stat().st_size
        except FileNotFoundError:
            continue
    # Zipped rows take about a tenth of what the database takes on disk.
    rows = db.execute(text("SELECT pg_database_size(current_database())")).scalar_one() // 10
    folder.tidy()
    state = folder.read_state("previous")
    return BackupStatus(
        supported=True,
        last_backup_at=install_state.get_marker(db, restore.LAST_BACKUP),
        size=sizes[False] + rows,
        product_pictures_size=sizes[True],
        undo=UndoOffer(**state) if state else None,
    )


@router.post("/backup", response_model=ReadyBackup, status_code=201, summary="Make a backup")
def create(body: BackupRequest, db: Session = Depends(get_db)):
    """Make the file. ``GET /backup/files/{id}`` downloads it."""
    engine = _postgres(db)
    name = uuid.uuid4().hex
    db.close()
    try:
        with guard.one_job():
            folder.tidy()
            folder.remove(folder.work("ready"))
            path = folder.make("ready") / f"{name}.zip"
            try:
                path.touch(mode=0o600)
                archive.write(
                    engine, path, folder.uploads(), product_pictures=body.product_pictures
                )
            except OSError:
                folder.remove(path)
                raise BackupError(messages.NO_SPACE, 507) from None
            except BaseException:
                folder.remove(path)
                raise
    except BackupError as error:
        raise _refusal(error) from None
    return ReadyBackup(id=name, size=path.stat().st_size)


@router.get("/backup/files/{name}", response_class=FileResponse, summary="Download a backup")
def download(name: str, db: Session = Depends(get_db)):
    """The file. It stays for an hour, for a browser that asks again."""
    path = _file("ready", name)
    made = datetime.fromtimestamp(path.stat().st_mtime, tz=timezone.utc)

    install_state.set_marker(db, restore.LAST_BACKUP, made.isoformat(timespec="seconds"))
    db.commit()
    return FileResponse(
        path,
        media_type="application/zip",
        filename=f"hoppybrew-{made.date().isoformat()}.zip",
        headers={"Cache-Control": "private, no-store"},
    )


@router.post(
    "/backup/uploads", response_model=UploadState, status_code=201, summary="Start an upload"
)
def start_upload(body: UploadRequest, db: Session = Depends(get_db)):
    """A backup is sent in pieces: many proxies refuse one large request."""
    _postgres(db)
    if body.size > settings.MAX_BACKUP_SIZE:
        raise _refusal(messages.too_big(settings.MAX_BACKUP_SIZE))
    # One at a time: an earlier one was given up.
    folder.remove(folder.work("incoming"))
    name = uuid.uuid4().hex
    path = folder.make("incoming") / f"{name}.zip"
    if body.size > folder.free():
        raise _refusal(BackupError(messages.NO_SPACE, 507))
    path.touch(mode=0o600)
    return UploadState(id=name, received=0)


@router.put(
    "/backup/uploads/{name}", response_model=UploadState, summary="Send the next piece"
)
async def upload_piece(name: str, request: Request, offset: int = Query(ge=0)):
    """The body is the piece. Always go on from ``received``: a piece sent
    twice, after a lost answer, is not written twice."""
    path = _file("incoming", name)
    received = path.stat().st_size
    if offset == received:
        with open(path, "ab") as out:
            async for block in request.stream():
                if out.tell() + len(block) > settings.MAX_BACKUP_SIZE:
                    raise _refusal(messages.too_big(settings.MAX_BACKUP_SIZE))
                await run_in_threadpool(out.write, block)
    return UploadState(id=name, received=path.stat().st_size)


@router.get(
    "/backup/uploads/{name}", response_model=BackupContents, summary="Look into a backup"
)
def look(
    name: str,
    db: Session = Depends(get_db),
    user: Optional[Users] = Depends(require_admin_if_auth_enabled),
):
    """Check the whole file and say what is in it, and what is here now."""
    path = _file("incoming", name)
    try:
        contents = _check(path)
    except BackupError as error:
        folder.remove(path)
        raise _refusal(error) from None
    manifest = contents.manifest
    return BackupContents(
        created_at=manifest["created_at"],
        app_version=str(manifest["app_version"])[:20],
        product_pictures=contents.product_pictures,
        contents=manifest["contents"],
        now=archive.counts(db.connection()),
        admins=contents.admins[:5],
        you_stay=_stays(user, contents),
    )


@router.delete("/backup/uploads/{name}", status_code=204, summary="Drop an uploaded backup")
def drop_upload(name: str):
    folder.remove(_file("incoming", name))


def _run(db: Session, user: Optional[Users], contents: Optional[archive.Contents]) -> bool:
    engine = _postgres(db)
    username = user.username if user else None
    # This request read the account; the restore waits for every open session.
    db.close()
    restore.run(engine, contents)
    if username is None:
        return True
    with Session(engine) as fresh:
        found = fresh.query(Users).filter(Users.username == username).first()
        return bool(found and found.is_active and found.role.value == "admin")


@router.post(
    "/backup/uploads/{name}/restore", response_model=RestoreResult, summary="Restore a backup"
)
def restore_upload(
    name: str,
    db: Session = Depends(get_db),
    user: Optional[Users] = Depends(require_admin_if_auth_enabled),
):
    """Replace everything with the backup. What was here is kept for the undo."""
    path = _file("incoming", name)
    try:
        with guard.one_job():
            stays = _run(db, user, _check(path))
    except BackupError as error:
        raise _refusal(error) from None
    folder.remove(path)
    return RestoreResult(you_stay=stays)


@router.post("/backup/undo", response_model=RestoreResult, summary="Undo the last restore")
def undo_restore(
    db: Session = Depends(get_db),
    user: Optional[Users] = Depends(require_admin_if_auth_enabled),
):
    """Put back what the last restore replaced."""
    try:
        with guard.one_job():
            return RestoreResult(you_stay=_run(db, user, None))
    except BackupError as error:
        raise _refusal(error) from None
