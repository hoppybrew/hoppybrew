"""One row per water: recipes point at it, and the copies are joined (#208).

``water.recipe_id`` made a water belong to one recipe, so every Brewfather
import wrote its own copy: 60 recipes, 60 rows called "Default". The link now
runs the other way, as it does for equipment since ``0077``:
``recipes.source_water_profile_id`` and ``recipes.target_water_profile_id``,
both ``ON DELETE SET NULL``.

What happens to the rows, in this order:

1. Every recipe gets the source and the target water that carried its id.
2. Rows that are the same water become one: same kind, same name without the
   ``(2)`` an import adds, same owner, and the same value in **every** other
   column. A water with one other figure or note stays. A default water is
   kept before a copy of it, and otherwise the oldest row.
3. Recipes and batches that used a copy use the one that stays.
4. Two waters of one kind that still share a name get a number, since they
   are different waters.
5. ``water.recipe_id`` goes.

Safe to re-run: without ``water.recipe_id`` there is nothing left to do.

The downgrade puts the column back and fills it with one recipe per water. It
cannot bring back the copies; the backup from before the upgrade can.

Revision ID: 0114_shared_water
Revises: 0113_wine_whisky_tastings
Create Date: 2026-12-26
"""

import logging
import re

import sqlalchemy as sa
from alembic import op


# revision identifiers, used by Alembic.
revision = "0114_shared_water"
down_revision = "0113_wine_whisky_tastings"
branch_labels = None
depends_on = None

log = logging.getLogger("alembic.runtime.migration")

LINKS = {
    "source": "source_water_profile_id",
    "target": "target_water_profile_id",
}
BATCH_LINKS = ("water_profile_id", "source_water_profile_id", "target_water_profile_id")

# What says nothing about the water itself.
NOT_THE_WATER = {"id", "name", "recipe_id", "is_default", "is_custom", "created_at", "updated_at"}

_SUFFIX = re.compile(r"\s*\(\d+\)$")


def _columns(table: str) -> set:
    insp = sa.inspect(op.get_bind())
    if not insp.has_table(table):
        return set()
    return {column["name"] for column in insp.get_columns(table)}


def _base_name(name) -> str:
    return _SUFFIX.sub("", (name or "").strip()).strip().lower()


def _repoint(bind, table: str, column: str, keep: int, copies: list) -> None:
    bind.execute(
        sa.text(
            f"UPDATE {table} SET {column} = :keep WHERE {column} IN :copies"  # nosec B608 # names are constants of this file
        ).bindparams(sa.bindparam("copies", expanding=True)),
        {"keep": keep, "copies": copies},
    )


def _join_copies(bind) -> int:
    rows = bind.execute(sa.text("SELECT * FROM water ORDER BY id")).mappings().all()
    same = {}
    for row in rows:
        key = (_base_name(row["name"]),) + tuple(
            row[column] for column in sorted(row.keys()) if column not in NOT_THE_WATER
        )
        same.setdefault(key, []).append(row)

    gone = 0
    for members in same.values():
        members.sort(key=lambda row: (not row["is_default"], row["id"]))
        keep = members[0]["id"]
        # A default water is the app's own: two of them are never joined.
        copies = [row["id"] for row in members[1:] if not row["is_default"]]
        if not copies:
            continue
        for column in LINKS.values():
            _repoint(bind, "recipes", column, keep, copies)
        for column in BATCH_LINKS:
            _repoint(bind, "batches", column, keep, copies)
        bind.execute(
            sa.text("DELETE FROM water WHERE id IN :copies").bindparams(
                sa.bindparam("copies", expanding=True)
            ),
            {"copies": copies},
        )
        gone += len(copies)
    return gone


def _tell_names_apart(bind) -> None:
    rows = bind.execute(
        sa.text("SELECT id, name, profile_type, is_default FROM water ORDER BY is_default DESC, id")
    ).mappings().all()
    taken = {(row["profile_type"], row["name"]) for row in rows}
    seen = set()
    for row in rows:
        kind, name = row["profile_type"], row["name"]
        if (kind, name) not in seen or row["is_default"]:
            seen.add((kind, name))
            continue
        number = 2
        while (kind, f"{name[:240]} ({number})") in taken:
            number += 1
        new = f"{name[:240]} ({number})"
        taken.add((kind, new))
        bind.execute(sa.text("UPDATE water SET name = :name WHERE id = :id"), {"name": new, "id": row["id"]})


def upgrade() -> None:
    recipes = _columns("recipes")
    if not recipes:
        return
    missing = [column for column in LINKS.values() if column not in recipes]
    if missing:
        with op.batch_alter_table("recipes") as batch:
            for column in missing:
                batch.add_column(sa.Column(column, sa.Integer(), nullable=True))
                batch.create_foreign_key(
                    f"recipes_{column}_fkey", "water", [column], ["id"], ondelete="SET NULL"
                )
                batch.create_index(f"ix_recipes_{column}", [column])

    if "recipe_id" not in _columns("water"):
        return
    bind = op.get_bind()
    for kind, column in LINKS.items():
        bind.execute(
            sa.text(
                f"UPDATE recipes SET {column} = ("  # nosec B608 # names are constants of this file
                "SELECT MIN(w.id) FROM water w WHERE w.recipe_id = recipes.id AND w.profile_type = :kind"
                f") WHERE {column} IS NULL"
            ),
            {"kind": kind},
        )
    gone = _join_copies(bind)
    if gone:
        log.info("0114: joined %s copies of a water with the one they were a copy of", gone)
    _tell_names_apart(bind)

    insp = sa.inspect(bind)
    keys = [
        key["name"] for key in insp.get_foreign_keys("water")
        if key["constrained_columns"] == ["recipe_id"] and key["name"]
    ]
    indexes = [
        index["name"] for index in insp.get_indexes("water")
        if index["column_names"] == ["recipe_id"]
    ]
    with op.batch_alter_table("water") as batch:
        for name in indexes:
            batch.drop_index(name)
        for name in keys:
            batch.drop_constraint(name, type_="foreignkey")
        batch.drop_column("recipe_id")


def downgrade() -> None:
    water = _columns("water")
    if water and "recipe_id" not in water:
        with op.batch_alter_table("water") as batch:
            batch.add_column(sa.Column("recipe_id", sa.Integer(), nullable=True))
            batch.create_foreign_key("water_recipe_id_fkey", "recipes", ["recipe_id"], ["id"])
            batch.create_index("ix_water_recipe_id", ["recipe_id"])
    present = [column for column in LINKS.values() if column in _columns("recipes")]
    if not present:
        return
    bind = op.get_bind()
    for column in present:
        bind.execute(
            sa.text(
                "UPDATE water SET recipe_id = ("  # nosec B608 # names are constants of this file
                f"SELECT MIN(r.id) FROM recipes r WHERE r.{column} = water.id"
                ") WHERE recipe_id IS NULL"
            )
        )
    with op.batch_alter_table("recipes") as batch:
        for column in present:
            batch.drop_index(f"ix_recipes_{column}")
            batch.drop_constraint(f"recipes_{column}_fkey", type_="foreignkey")
            batch.drop_column(column)
