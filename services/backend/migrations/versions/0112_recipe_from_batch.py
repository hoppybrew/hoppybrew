"""The batch a recipe was made from, for "Brew again" (#184).

One nullable column, empty after the upgrade: ``recipes.made_from_batch_id``.
Deleting the batch leaves the recipe without the link.

Safe to re-run: a column that is there already is not added again. The
downgrade drops it, and logs first how many recipes held something.

Revision ID: 0112_recipe_from_batch
Revises: 0111_third_stage_temperature
Create Date: 2026-12-26
"""

import logging

import sqlalchemy as sa
from alembic import op


# revision identifiers, used by Alembic.
revision = "0112_recipe_from_batch"
down_revision = "0111_third_stage_temperature"
branch_labels = None
depends_on = None

log = logging.getLogger("alembic.runtime.migration")

COLUMN = "made_from_batch_id"
INDEX = "ix_recipes_made_from_batch_id"
CONSTRAINT = "recipes_made_from_batch_id_fkey"


def _columns() -> set:
    insp = sa.inspect(op.get_bind())
    if not insp.has_table("recipes"):
        return set()
    return {column["name"] for column in insp.get_columns("recipes")}


def upgrade() -> None:
    columns = _columns()
    if columns and COLUMN not in columns:
        with op.batch_alter_table("recipes") as batch:
            batch.add_column(sa.Column(COLUMN, sa.Integer(), nullable=True))
            batch.create_foreign_key(
                CONSTRAINT, "batches", [COLUMN], ["id"], ondelete="SET NULL"
            )
            batch.create_index(INDEX, [COLUMN])


def downgrade() -> None:
    if COLUMN in _columns():
        held = op.get_bind().execute(
            sa.text(f"SELECT count(*) FROM recipes WHERE {COLUMN} IS NOT NULL")
        ).scalar()
        log.info("0112 downgrade: %s recipes lose the link to their batch", held)
        with op.batch_alter_table("recipes") as batch:
            batch.drop_index(INDEX)
            batch.drop_constraint(CONSTRAINT, type_="foreignkey")
            batch.drop_column(COLUMN)
