"""What ``0113_wine_whisky_tastings`` does to a PostgreSQL schema and its rows.

The CHECK on ``tastings.beverage_type`` lets wine and whisky in. Proved on a
real server: the rows that were there stay as they are, anything else is still
refused, a second run is harmless, and the downgrade keeps every tasting and
only forgets that one was a wine or a whisky.

Skips without a server; runs in the ``migrations`` job of
``.github/workflows/pr-validation.yml``.
"""

from __future__ import annotations

import importlib.util
import os
import uuid
from pathlib import Path

import pytest
from sqlalchemy import create_engine, text
from sqlalchemy.engine import make_url
from sqlalchemy.exc import IntegrityError

from .chain import chain_head, chain_revisions

POSTGRES_URL = os.getenv("TEST_POSTGRES_URL")
BACKEND = Path(__file__).resolve().parents[2]

needs_postgres = pytest.mark.skipif(
    not POSTGRES_URL,
    reason="set TEST_POSTGRES_URL to a PostgreSQL server to run the 0113 tests",
)

REVISION = "0113_wine_whisky_tastings"


def _migration():
    path = BACKEND / "migrations" / "versions" / ("%s.py" % REVISION)
    spec = importlib.util.spec_from_file_location("migration_0113", path)
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


PREVIOUS = _migration().down_revision


@pytest.fixture
def pg_engine():
    admin_url = make_url(POSTGRES_URL)
    name = "hb_0113_%s" % uuid.uuid4().hex[:10]
    admin = create_engine(admin_url, isolation_level="AUTOCOMMIT")
    with admin.connect() as conn:
        conn.execute(text('CREATE DATABASE "%s"' % name))
    engine = create_engine(admin_url.set(database=name))
    try:
        yield engine
    finally:
        engine.dispose()
        with admin.connect() as conn:
            conn.execute(
                text(
                    "SELECT pg_terminate_backend(pid) FROM pg_stat_activity "
                    "WHERE datname = :n AND pid <> pg_backend_pid()"
                ),
                {"n": name},
            )
            conn.execute(text('DROP DATABASE IF EXISTS "%s"' % name))
        admin.dispose()


def _alembic(engine, command_name, revision):
    from alembic import command
    from alembic.config import Config

    with engine.begin() as connection:
        config = Config()
        config.set_main_option("script_location", str(BACKEND / "migrations"))
        config.attributes["connection"] = connection
        getattr(command, command_name)(config, revision)


def _run(engine, sql):
    with engine.begin() as conn:
        return conn.execute(text(sql))


def _add(engine, name, drink):
    value = "NULL" if drink is None else "'%s'" % drink
    _run(
        engine,
        "INSERT INTO tastings (drink_name, beverage_type, created_at, updated_at) "
        "VALUES ('%s', %s, now(), now())" % (name, value),
    )


def _drinks(engine):
    with engine.connect() as conn:
        return dict(conn.execute(text("SELECT drink_name, beverage_type FROM tastings")).all())


SEEDED = {"A pils": "beer", "A cider": "cider", "Something": None}


@pytest.fixture
def seeded(pg_engine):
    _alembic(pg_engine, "upgrade", PREVIOUS)
    for name, drink in SEEDED.items():
        _add(pg_engine, name, drink)
    return pg_engine


def test_this_revision_sits_right_after_its_parent():
    revisions = chain_revisions()
    assert revisions[revisions.index(REVISION) - 1] == PREVIOUS
    assert revisions.index(REVISION) <= revisions.index(chain_head())


@needs_postgres
def test_wine_and_whisky_are_let_in_and_nothing_else(seeded):
    with pytest.raises(IntegrityError):
        _add(seeded, "Too early", "wine")
    for _ in range(2):
        _alembic(seeded, "upgrade", REVISION)
        assert _drinks(seeded) == SEEDED
        _alembic(seeded, "stamp", PREVIOUS)
    _add(seeded, "A riesling", "wine")
    _add(seeded, "An Islay", "whisky")
    with pytest.raises(IntegrityError):
        _add(seeded, "A mead", "mead")


@needs_postgres
def test_the_downgrade_keeps_every_tasting(seeded):
    _alembic(seeded, "upgrade", REVISION)
    _add(seeded, "A riesling", "wine")
    _add(seeded, "An Islay", "whisky")
    for _ in range(2):
        _alembic(seeded, "downgrade", PREVIOUS)
        assert _drinks(seeded) == {**SEEDED, "A riesling": None, "An Islay": None}
        with pytest.raises(IntegrityError):
            _add(seeded, "Too late", "wine")
        # And once more, for a downgrade that was interrupted.
        _run(seeded, "UPDATE alembic_version SET version_num = '%s'" % REVISION)
