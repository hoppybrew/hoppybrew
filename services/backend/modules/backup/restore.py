"""Replace the install's data with a backup's: all of it, or nothing.

The new data is built beside the old, in a schema of its own: Alembic makes the
tables the backup was made with, its rows are copied in, and Alembic brings
them up to this version, so an older backup is upgraded the same way an older
install is. Then two renames in one transaction put it in the old one's place.
(Dropping and creating every table in one transaction took 4,500 locks, and a
standard PostgreSQL has some 6,400 for everybody.) The uploads are moved just
before the commit and moved back if it fails; ``recover`` does that at the next
start if the server stopped in between.
"""

from __future__ import annotations

import json
import uuid
import zipfile
from typing import Any, Dict, List, Optional, Tuple

import psycopg
from alembic import command
from psycopg import sql
from sqlalchemy import create_engine, inspect, text
from sqlalchemy.exc import DBAPIError
from sqlalchemy.orm import Session
from sqlalchemy.pool import NullPool

from logger_config import get_logger
from modules import backup as messages
from modules import install_state
from modules.backup import BackupError, archive, folder, guard
from modules.schema_manager import _alembic_config

logger = get_logger(__name__)

#: Markers in the install's own state (``modules/install_state.py``).
LAST_BACKUP = "last_backup_at"
RESTORE = "restore_id"

#: Rows with a key that are still "the same" after a restore: all of these
#: columns equal. A key never follows a row to another address.
_SAME_ROW: Dict[str, Tuple[str, ...]] = {
    "ai_settings": ("id", "provider", "base_url"),
    "video_library_config": ("id",),
    "notification_settings": ("owner", "server_url"),
    "devices": ("id", "name", "device_type"),
    "scraper_configurations": ("id", "scraper_type", "base_url"),
}
#: Where the new data is built, and where the old goes until it is dropped.
NEW = "hoppybrew_restore"
OLD = "hoppybrew_replaced"

_OWNER = '(SELECT username FROM "user" WHERE "user".id = notification_settings.user_id)'


def _keys(connection) -> Dict[str, List[Dict[str, Any]]]:
    """The keys of this install, with the row each belongs to."""
    found = {}
    for table, secrets in archive.SECRETS.items():
        same = ", ".join(f"{_OWNER} AS owner" if c == "owner" else c for c in _SAME_ROW[table])
        some = " OR ".join(f"{c} IS NOT NULL" for c in secrets)
        rows = connection.execute(
            text(f"SELECT {same}, {', '.join(secrets)} FROM {table} WHERE {some}")  # noqa: S608
        )
        found[table] = [dict(row._mapping) for row in rows]
    return found


def _put_keys_back(connection, kept: Dict[str, List[Dict[str, Any]]]) -> None:
    for table, rows in kept.items():
        for row in rows:
            for secret in archive.SECRETS[table]:
                value = row[secret]
                if value is None:
                    continue
                where = " AND ".join(
                    f"{_OWNER if c == 'owner' else c} IS NOT DISTINCT FROM :{c}"
                    for c in _SAME_ROW[table]
                )
                typed = f"CAST(:value AS {'json' if isinstance(value, (dict, list)) else 'text'})"
                connection.execute(
                    text(
                        f"UPDATE {table} SET {secret} = {typed} "  # noqa: S608
                        f"WHERE {secret} IS NULL AND {where}"
                    ),
                    {
                        **{c: row[c] for c in _SAME_ROW[table]},
                        "value": json.dumps(value) if isinstance(value, (dict, list)) else value,
                    },
                )


def _discard(engine, schema: str) -> None:
    """Drop a schema of ours, a table at a time to need few locks."""
    quote = engine.dialect.identifier_preparer.quote
    with engine.connect() as connection:
        tables = connection.execute(
            text("SELECT tablename FROM pg_tables WHERE schemaname = :s"), {"s": schema}
        ).scalars().all()
    for statement in (
        *(f"DROP TABLE IF EXISTS {schema}.{quote(t)} CASCADE" for t in tables),
        f"DROP SCHEMA IF EXISTS {schema} CASCADE",
    ):
        with engine.begin() as connection:
            connection.execute(text("SET LOCAL lock_timeout = '15s'"))
            connection.execute(text(statement))


_FOREIGN_KEYS = text(
    "SELECT c.relname, k.conname FROM pg_constraint k JOIN pg_class c ON c.oid = k.conrelid"
    " WHERE k.contype = 'f' AND NOT k.condeferrable"
    " AND k.connamespace = current_schema()::regnamespace"
)
_SEQUENCES = text(
    "SELECT c.relname, a.attname,"
    " pg_get_serial_sequence(quote_ident(c.relname), a.attname) AS sequence"
    " FROM pg_class c JOIN pg_attribute a ON a.attrelid = c.oid"
    " WHERE c.relkind = 'r' AND c.relnamespace = current_schema()::regnamespace"
    " AND a.attnum > 0 AND NOT a.attisdropped"
)


def _load(connection, contents: archive.Contents) -> None:
    """The backup's rows into the empty schema they came from."""
    quote = connection.dialect.identifier_preparer.quote
    look = inspect(connection)
    here = set(look.get_table_names()) - {"alembic_version"}
    tables = contents.manifest["tables"]
    if set(tables) != here or any(
        {c["name"] for c in look.get_columns(name)} != set(tables[name]["columns"])
        for name in here
    ):
        raise BackupError(messages.DAMAGED)
    # The migrations fill some tables; the backup has those rows itself.
    connection.execute(text(f"TRUNCATE {', '.join(quote(t) for t in sorted(here))}"))
    # Checked at the end, so the order of the tables does not matter.
    keys = [(quote(t), quote(k)) for t, k in connection.execute(_FOREIGN_KEYS)]
    for table, key in keys:
        connection.execute(
            text(f"ALTER TABLE {table} ALTER CONSTRAINT {key} DEFERRABLE INITIALLY DEFERRED")
        )
    cursor = connection.connection.driver_connection.cursor()
    with zipfile.ZipFile(contents.path) as zipped:
        for name, table in tables.items():
            query = sql.SQL("COPY {} ({}) FROM STDIN WITH (FORMAT csv, HEADER true)").format(
                sql.Identifier(name), sql.SQL(", ").join(map(sql.Identifier, table["columns"]))
            )
            with zipped.open(f"data/{name}.csv") as rows, cursor.copy(query) as copy:
                while block := rows.read(1024 * 1024):
                    copy.write(block)
            if cursor.rowcount != table["rows"]:
                raise BackupError(messages.DAMAGED)
    connection.execute(text("SET CONSTRAINTS ALL IMMEDIATE"))
    for table, key in keys:
        connection.execute(
            text(f"ALTER TABLE {table} ALTER CONSTRAINT {key} NOT DEFERRABLE")
        )
    for table, column, sequence in connection.execute(_SEQUENCES).all():
        if sequence and table in here:
            connection.execute(text(
                f"SELECT setval('{sequence}', greatest(max({quote(column)}), 1),"  # noqa: S608
                f" max({quote(column)}) IS NOT NULL) FROM {quote(table)}"
            ))


def _build(engine, contents: archive.Contents, markers: Dict[str, str], kept: dict) -> None:
    """The backup's data, at this version, in the schema ``NEW``."""
    with engine.begin() as connection:
        connection.execute(text(f"CREATE SCHEMA {NEW}"))
    beside = create_engine(
        engine.url, poolclass=NullPool,
        connect_args={"options": f"-csearch_path={NEW} -cTimeZone=UTC"},
    )
    with beside.begin() as connection:
        command.upgrade(_alembic_config(connection), contents.manifest["revision"])
    with beside.begin() as connection:
        _load(connection, contents)
    with beside.begin() as connection:
        command.upgrade(_alembic_config(connection), "head")
        _put_keys_back(connection, kept)
        with Session(bind=connection, join_transaction_mode="create_savepoint") as db:
            for name, value in markers.items():
                install_state.set_marker(db, name, value)
            db.commit()


def _hold(connection) -> None:
    """From here to the switch nothing is written to the old data, so the copy
    for the undo has everything. Reading goes on."""
    quote = connection.dialect.identifier_preparer.quote
    tables = ", ".join(quote(t) for t in archive.model_tables())
    connection.execute(text("SET LOCAL lock_timeout = '15s'"))
    connection.execute(text(f"LOCK TABLE {tables} IN SHARE MODE"))


def _switch(connection) -> None:
    """``NEW`` becomes the app's schema. What is not the app's moves along."""
    quote = connection.dialect.identifier_preparer.quote
    home = quote(connection.execute(text("SELECT current_schema()")).scalar_one())
    strangers = connection.execute(
        text(
            "SELECT tablename FROM pg_tables WHERE schemaname = current_schema()"
            " AND tablename <> ALL(:ours)"
        ),
        {"ours": [*archive.model_tables(), "alembic_version"]},
    ).scalars().all()
    extensions = connection.execute(
        text("SELECT extname FROM pg_extension WHERE extnamespace = current_schema()::regnamespace")
    ).scalars().all()
    connection.execute(text(f"ALTER SCHEMA {home} RENAME TO {OLD}"))
    connection.execute(text(f"ALTER SCHEMA {NEW} RENAME TO {home}"))
    connection.execute(text(f"GRANT USAGE ON SCHEMA {home} TO PUBLIC"))
    for name in strangers:
        connection.execute(text(f"ALTER TABLE {OLD}.{quote(name)} SET SCHEMA {home}"))
    for name in extensions:
        connection.execute(text(f"ALTER EXTENSION {quote(name)} SET SCHEMA {home}"))


def run(engine, contents: Optional[archive.Contents] = None) -> None:
    """Restore ``contents``, or without it undo the last restore."""
    undo = contents is None
    if undo:
        state = folder.read_state("previous")
        if not state:
            raise BackupError(messages.NOTHING_TO_UNDO, 404)
        contents = archive.read(
            folder.work("previous", "database.zip"), unpacked_here=False
        )
        incoming = folder.make("previous", "files")
        # Also when there were none before: then the backup's go away again.
        pictures = state["product_pictures"]
    else:
        incoming = folder.unpack(contents)
        pictures = contents.product_pictures
    marker = uuid.uuid4().hex
    with guard.replacing_data():
        try:
            folder.remove(folder.work("next"))
            _discard(engine, NEW)
            _discard(engine, OLD)
            copy = folder.make("next") / "database.zip"
            # Stays on this server, so the keys are in it: an undo is complete.
            copy.touch(mode=0o600)
            with engine.connect() as connection, connection.begin():
                _hold(connection)
                archive.write(engine, copy, None, secrets=True)
                folder.write_state(
                    "next", marker, contents.manifest["created_at"],
                    product_pictures=pictures, undone=undo,
                )
                markers = {RESTORE: marker}
                if not undo:
                    markers[LAST_BACKUP] = contents.manifest["created_at"]
                _build(engine, contents, markers, _keys(connection))
                _switch(connection)
                folder.swap(incoming, product_pictures=pictures)
            folder.finish(undone=undo)
            _discard(engine, OLD)
        except BaseException as error:
            if not _saved(engine, marker):
                folder.give_up()
                _clear(engine, NEW)
                raise _explained(error) from None
            # The data is in; the next start clears away what is left over.
            logger.exception("Tidying up after a restore failed")
        finally:
            # Connections remember the old tables.
            engine.dispose()


def _clear(engine, schema: str) -> None:
    try:
        _discard(engine, schema)
    except Exception:
        logger.exception("Could not drop %s; the next start tries again", schema)


def _explained(error: BaseException) -> BaseException:
    if isinstance(error, BackupError) or not isinstance(error, Exception):
        return error
    cause = error.orig if isinstance(error, DBAPIError) else error
    if isinstance(cause, psycopg.errors.LockNotAvailable):
        return BackupError(messages.IN_USE, 503)
    logger.error("Restoring a backup failed", exc_info=error)
    if isinstance(cause, (psycopg.DataError, psycopg.IntegrityError)):
        return BackupError(messages.DAMAGED)
    return BackupError(messages.FAILED, 500)


def _saved(engine, marker: str) -> bool:
    """Did the restore with this marker reach the database?"""
    with Session(engine) as db:
        return install_state.get_marker(db, RESTORE) == marker


def recover(engine) -> None:
    """At startup: finish or take back a restore the server stopped in."""
    if engine.dialect.name != "postgresql":
        return
    state = folder.read_state("next")
    if state is not None and _saved(engine, state["marker"]):
        logger.warning("The server stopped at the end of a restore; finishing it")
        folder.finish(undone=bool(state.get("undone")))
    elif folder.work("next").exists():
        logger.warning("The server stopped during a restore; the old data is unchanged")
        folder.give_up()
    for schema in (NEW, OLD):
        _discard(engine, schema)
    folder.tidy()
