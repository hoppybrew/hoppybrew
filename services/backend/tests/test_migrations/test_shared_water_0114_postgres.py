"""What ``0114_shared_water`` does to a PostgreSQL schema and its rows (#208).

Recipes used to own their water, so an import left one copy per recipe. Proved
on a real server: the copies become one row and every recipe and batch keeps
its water; a water that differs in anything stays; a second run is harmless.

Skips without a server; runs in the ``migrations`` job of
``.github/workflows/pr-validation.yml``.
"""

from __future__ import annotations

import importlib.util
import os
import uuid
from pathlib import Path

import pytest
from sqlalchemy import create_engine, inspect, text
from sqlalchemy.engine import make_url

from .chain import chain_head, chain_revisions

POSTGRES_URL = os.getenv("TEST_POSTGRES_URL")
BACKEND = Path(__file__).resolve().parents[2]

needs_postgres = pytest.mark.skipif(
    not POSTGRES_URL,
    reason="set TEST_POSTGRES_URL to a PostgreSQL server to run the 0114 tests",
)

REVISION = "0114_shared_water"


def _migration():
    path = BACKEND / "migrations" / "versions" / ("%s.py" % REVISION)
    spec = importlib.util.spec_from_file_location("migration_0114", path)
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


PREVIOUS = _migration().down_revision


@pytest.fixture
def pg_engine():
    admin_url = make_url(POSTGRES_URL)
    name = "hb_0114_%s" % uuid.uuid4().hex[:10]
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


def _run(engine, sql, **values):
    with engine.begin() as conn:
        return conn.execute(text(sql), values)


def _rows(engine, sql):
    with engine.connect() as conn:
        return [tuple(row) for row in conn.execute(text(sql))]


def _water(engine, id, name, recipe=None, kind="source", calcium=18, default=False, notes=None):
    _run(
        engine,
        "INSERT INTO water (id, name, profile_type, calcium, magnesium, sodium, chloride, sulfate, "
        "bicarbonate, is_default, is_custom, notes, recipe_id, created_at, updated_at) VALUES "
        "(:id, :name, :kind, :calcium, 0, 6, 10, 8, 43, :default, true, :notes, :recipe, now(), now())",
        id=id, name=name, kind=kind, calcium=calcium, default=default, notes=notes, recipe=recipe,
    )


@pytest.fixture
def seeded(pg_engine):
    _alembic(pg_engine, "upgrade", PREVIOUS)
    # The chain puts the app's own waters in.
    _run(pg_engine, "DELETE FROM water")
    _run(pg_engine, "INSERT INTO recipes (id, name) SELECT n, 'Beer ' || n FROM generate_series(1, 6) n")
    _water(pg_engine, 901, "Default", recipe=1)
    _water(pg_engine, 902, "Default", recipe=2)
    _water(pg_engine, 903, "Default (3)", recipe=3)
    # The same name, another water.
    _water(pg_engine, 904, "Default", recipe=4, calcium=31)
    # The same figures as 901, with a note.
    _water(pg_engine, 905, "Default", recipe=5, notes="From the well")
    _water(pg_engine, 906, "Pale", recipe=1, kind="target")
    _water(pg_engine, 907, "Pale", recipe=2, kind="target")
    # The app's own water, newer than the copy of it.
    _water(pg_engine, 908, "Hoppy", recipe=3, kind="target", calcium=110)
    _water(pg_engine, 909, "Hoppy", kind="target", calcium=110, default=True)
    _run(
        pg_engine,
        "INSERT INTO batches (recipe_id, batch_name, batch_number, batch_size, brewer, brew_date, status, "
        "source_water_profile_id, target_water_profile_id, water_profile_id, created_at, updated_at) "
        "VALUES (3, 'One', 1, 20, 'Tester', now(), 'complete', 903, 907, 908, now(), now())",
    )
    return pg_engine


def test_this_revision_sits_right_after_its_parent():
    revisions = chain_revisions()
    assert revisions[revisions.index(REVISION) - 1] == PREVIOUS
    assert revisions.index(REVISION) <= revisions.index(chain_head())


WATER = [
    (901, "Default"), (904, "Default (2)"), (905, "Default (3)"), (906, "Pale"), (909, "Hoppy"),
]
RECIPES = [
    (1, 901, 906), (2, 901, 906), (3, 901, 909), (4, 904, None), (5, 905, None), (6, None, None),
]


def _after(engine):
    return (
        _rows(engine, "SELECT id, name FROM water ORDER BY id"),
        _rows(
            engine,
            "SELECT id, source_water_profile_id, target_water_profile_id FROM recipes ORDER BY id",
        ),
    )


@needs_postgres
def test_the_copies_become_one_and_everybody_keeps_their_water(seeded):
    _alembic(seeded, "upgrade", REVISION)
    assert _after(seeded) == (WATER, RECIPES)
    assert _rows(
        seeded,
        "SELECT source_water_profile_id, target_water_profile_id, water_profile_id FROM batches",
    ) == [(901, 906, 909)]
    assert "recipe_id" not in {c["name"] for c in inspect(seeded).get_columns("water")}

    _alembic(seeded, "stamp", PREVIOUS)
    _alembic(seeded, "upgrade", REVISION)
    assert _after(seeded) == (WATER, RECIPES)

    # Deleting a water leaves the recipe.
    _run(seeded, "DELETE FROM water WHERE id = 904")
    assert _rows(seeded, "SELECT source_water_profile_id FROM recipes WHERE id = 4") == [(None,)]


@needs_postgres
def test_the_downgrade_gives_each_water_a_recipe_again(seeded):
    def shape():
        insp = inspect(seeded)
        return [
            (
                {c["name"]: str(c["type"]) for c in insp.get_columns(table)},
                sorted(i["name"] for i in insp.get_indexes(table)),
                sorted(f["name"] for f in insp.get_foreign_keys(table)),
            )
            for table in ("water", "recipes")
        ]

    before = shape()
    _alembic(seeded, "upgrade", REVISION)
    for _ in range(2):
        _alembic(seeded, "downgrade", PREVIOUS)
        assert shape() == before
        assert _rows(seeded, "SELECT id, recipe_id FROM water ORDER BY id") == [
            (901, 1), (904, 4), (905, 5), (906, 1), (909, 3),
        ]
        # And once more, for a downgrade that was interrupted.
        _run(seeded, "UPDATE alembic_version SET version_num = '%s'" % REVISION)
