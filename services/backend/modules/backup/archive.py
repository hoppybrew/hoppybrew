"""The backup file: a zip of plain tables and the uploaded files.

* ``manifest.json``: format, app version, schema revision, date, and for each
  table its columns and number of rows.
* ``data/<table>.csv``: the rows, with a header.
* ``files/...``: the uploads folder, the shop's product pictures only if asked.

Rows and not SQL, on purpose: restoring somebody's file must never run
anything that is written in it.
"""

from __future__ import annotations

import csv
import io
import json
import shutil
import zipfile
import zlib
from dataclasses import dataclass, field
from datetime import datetime, timezone
from pathlib import Path, PurePosixPath
from typing import Dict, Iterator, List, Optional, Tuple

from alembic.script import ScriptDirectory
from psycopg import sql
from sqlalchemy import text

from app_version import get_version
from modules import backup as messages
from modules.backup import BackupError
from modules.schema_manager import _alembic_config

FORMAT = "hoppybrew-backup"
FORMAT_VERSION = 1
MANIFEST = "manifest.json"
MAX_MANIFEST = 1024 * 1024
#: The folder of the pictures downloaded from shops. They can be fetched again.
PRODUCT_PICTURES = "products"
#: Already compressed: zipping them again only costs time.
_PACKED = {".jpg", ".jpeg", ".png", ".webp", ".gif", ".pdf", ".docx", ".zip"}

#: Keys to somebody's account elsewhere, stored readable. Never in a backup
#: that leaves the server. ``restore`` keeps the install's own where it can.
SECRETS: Dict[str, Tuple[str, ...]] = {
    "ai_settings": ("api_key",),
    "video_library_config": ("youtube_api_key",),
    "notification_settings": ("access_token",),
    "devices": ("brewfather_url",),
    "scraper_configurations": ("request_headers",),
}

#: What the restore dialog compares.
_COUNTS = {
    # Not the copy each batch keeps of its recipe: the Recipes page hides those too.
    "recipes": "SELECT count(*) FROM recipes WHERE is_batch IS NOT TRUE",
    "batches": "SELECT count(*) FROM batches",
    "readings": "SELECT count(*) FROM fermentation_readings",
    "orders": (
        "SELECT count(*) FROM (SELECT DISTINCT ordered_from_supplier_id, order_reference"
        " FROM wanted_items WHERE order_reference IS NOT NULL) AS o"
    ),
    "tastings": "SELECT count(*) FROM tastings",
}


def model_tables() -> Dict[str, List[str]]:
    """Every table of the app with its columns, by the models."""
    from database import Base
    import Database.Models  # noqa: F401 - register every table on Base

    return {t.name: [c.name for c in t.columns] for t in Base.metadata.sorted_tables}


def counts(connection) -> Dict[str, int]:
    return {name: connection.execute(text(q)).scalar_one() for name, q in _COUNTS.items()}


def uploaded_files(root: Path, product_pictures: bool = True) -> Iterator[Path]:
    """The regular files of the uploads folder; never a link, never a dot folder."""
    if not root.is_dir():
        return
    for top in sorted(root.iterdir()):
        if top.name.startswith(".") or top.is_symlink():
            continue
        if top.name == PRODUCT_PICTURES and not product_pictures:
            continue
        for path in [top] if top.is_file() else sorted(top.rglob("*")):
            if path.is_file() and not path.is_symlink():
                yield path


def write(
    engine, target: Path, uploads: Optional[Path], *,
    product_pictures: bool = True, secrets: bool = False,
) -> dict:
    """Write a backup to ``target``. ``uploads=None`` leaves the files out."""
    manifest = {
        "format": FORMAT,
        "format_version": FORMAT_VERSION,
        "app_version": get_version(),
        "created_at": datetime.now(timezone.utc).isoformat(timespec="seconds"),
        "product_pictures": uploads is not None and product_pictures,
        "tables": {},
    }
    with zipfile.ZipFile(target, "w", zipfile.ZIP_DEFLATED, allowZip64=True) as archive:
        # One snapshot for every table, whatever is saved meanwhile.
        with engine.connect().execution_options(
            isolation_level="REPEATABLE READ"
        ) as connection:
            connection.execute(text("SET LOCAL TimeZone = 'UTC'"))
            manifest["revision"] = connection.execute(
                text("SELECT version_num FROM alembic_version")
            ).scalar_one()
            manifest["contents"] = counts(connection)
            cursor = connection.connection.driver_connection.cursor()
            for name, columns in model_tables().items():
                hidden = () if secrets else SECRETS.get(name, ())
                picked = sql.SQL(", ").join(
                    sql.SQL("NULL AS {}").format(sql.Identifier(c))
                    if c in hidden else sql.Identifier(c)
                    for c in columns
                )
                query = sql.SQL(
                    "COPY (SELECT {} FROM {}) TO STDOUT WITH (FORMAT csv, HEADER true)"
                ).format(picked, sql.Identifier(name))
                with archive.open(f"data/{name}.csv", "w", force_zip64=True) as out:
                    with cursor.copy(query) as copy:
                        for block in copy:
                            out.write(block)
                manifest["tables"][name] = {"columns": columns, "rows": cursor.rowcount}
        if uploads is not None:
            for path in uploaded_files(uploads, product_pictures):
                packed = path.suffix.lower() in _PACKED
                try:
                    archive.write(
                        path, f"files/{path.relative_to(uploads).as_posix()}",
                        zipfile.ZIP_STORED if packed else zipfile.ZIP_DEFLATED,
                    )
                except FileNotFoundError:
                    continue  # Deleted since the folder was listed.
        archive.writestr(MANIFEST, json.dumps(manifest, indent=1))
    return manifest


@dataclass
class Contents:
    """What a file turned out to hold, once it has been checked."""

    path: Path
    manifest: dict
    #: (member of the zip, its place under the uploads folder)
    files: List[Tuple[str, PurePosixPath]] = field(default_factory=list)
    #: The accounts that can sign in as an administrator.
    admins: List[str] = field(default_factory=list)

    @property
    def product_pictures(self) -> bool:
        return self.manifest["product_pictures"]


def _place(name: str) -> PurePosixPath:
    """Where a file goes, or a refusal: nothing may land outside the uploads."""
    parts = name.split("/")[1:]
    if not parts or any(
        not p or p.startswith(".") or "\\" in p or "\0" in p or ":" in p for p in parts
    ):
        raise BackupError(messages.DAMAGED)
    return PurePosixPath(*parts)


def _manifest(archive: zipfile.ZipFile) -> dict:
    try:
        info = archive.getinfo(MANIFEST)
    except KeyError:
        raise BackupError(messages.NOT_A_BACKUP) from None
    if info.file_size > MAX_MANIFEST:
        raise BackupError(messages.NOT_A_BACKUP)
    manifest = json.loads(archive.read(info))
    if not isinstance(manifest, dict) or manifest.get("format") != FORMAT:
        raise BackupError(messages.NOT_A_BACKUP)
    version = str(manifest.get("app_version"))[:20]
    if not isinstance(manifest.get("format_version"), int):
        raise BackupError(messages.DAMAGED)
    if manifest["format_version"] > FORMAT_VERSION:
        raise messages.newer(version)
    revision = manifest.get("revision")
    known = {r.revision for r in ScriptDirectory.from_config(_alembic_config()).walk_revisions()}
    if not isinstance(revision, str):
        raise BackupError(messages.DAMAGED)
    if revision not in known:
        raise messages.newer(version)
    tables, contents = manifest.get("tables"), manifest.get("contents")
    datetime.fromisoformat(manifest["created_at"])
    if (
        not isinstance(tables, dict)
        or not isinstance(contents, dict)
        or not isinstance(manifest.get("product_pictures"), bool)
        or not all(isinstance(n, int) for n in contents.values())
        or not all(
            isinstance(t["rows"], int) and all(isinstance(c, str) for c in t["columns"])
            for t in tables.values()
        )
    ):
        raise BackupError(messages.DAMAGED)
    return manifest


def _admins(archive: zipfile.ZipFile) -> List[str]:
    with archive.open("data/user.csv") as raw:
        rows = csv.DictReader(io.TextIOWrapper(raw, "utf-8", newline=""))
        return [
            row["username"] for row in rows
            if row["role"] == "admin" and row["is_active"] == "t" and row["hashed_password"]
        ]


def read(path: Path, *, unpacked_here: bool = True) -> Contents:
    """Check a whole file, every byte of it, without changing anything.

    ``unpacked_here=False`` is for the copy an undo reads: its rows go straight
    to the database, so it needs no room for them on this disk (#156).
    """
    try:
        with zipfile.ZipFile(path) as archive:
            manifest = _manifest(archive)
            found = Contents(path, manifest)
            names = archive.namelist()
            tables = {f"data/{name}.csv" for name in manifest["tables"]}
            if len(set(names)) != len(names) or not tables <= set(names):
                raise BackupError(messages.DAMAGED)
            for name in names:
                if name == MANIFEST or name in tables:
                    continue
                if not name.startswith("files/"):
                    raise BackupError(messages.DAMAGED)
                found.files.append((name, _place(name)))
            unpacked = sum(info.file_size for info in archive.infolist())
            if unpacked_here and unpacked > shutil.disk_usage(path.parent).free:
                raise BackupError(messages.NO_SPACE, 507)
            # Reads everything and compares the checksums.
            if archive.testzip() is not None:
                raise BackupError(messages.DAMAGED)
            found.admins = _admins(archive)
            return found
    except BackupError:
        raise
    except (
        zipfile.BadZipFile, zlib.error, EOFError, NotImplementedError, RuntimeError,
        KeyError, TypeError, ValueError, AttributeError, csv.Error,
    ):
        # Not a zip at all is "not a backup"; a zip that breaks off is damaged.
        with open(path, "rb") as raw:
            is_zip = raw.read(4) == b"PK\x03\x04"
        raise BackupError(messages.DAMAGED if is_zip else messages.NOT_A_BACKUP) from None
