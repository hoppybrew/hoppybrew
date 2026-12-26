"""The temperature of a recipe's third fermentation stage (#167).

One nullable column, empty after the upgrade: ``recipes.tertiary_temp``, in
degrees Celsius like ``primary_temp`` and ``secondary_temp`` beside it. Until
now a BeerXML file's TERTIARY_TEMP was read and then dropped.

Safe to re-run: a column that is there already is not added again. The
downgrade drops it, and logs first how many recipes held something.

Revision ID: 0111_third_stage_temperature
Revises: 0110_shop_delivers_to
Create Date: 2026-12-26
"""

import logging

import sqlalchemy as sa
from alembic import op


# revision identifiers, used by Alembic.
revision = "0111_third_stage_temperature"
down_revision = "0110_shop_delivers_to"
branch_labels = None
depends_on = None

log = logging.getLogger("alembic.runtime.migration")

TABLE = "recipes"


def _columns() -> set:
    insp = sa.inspect(op.get_bind())
    if not insp.has_table(TABLE):
        return set()
    return {column["name"] for column in insp.get_columns(TABLE)}


def upgrade() -> None:
    columns = _columns()
    if columns and "tertiary_temp" not in columns:
        op.add_column(TABLE, sa.Column("tertiary_temp", sa.Float(), nullable=True))


def downgrade() -> None:
    if "tertiary_temp" not in _columns():
        return
    held = op.get_bind().execute(
        sa.text(f"SELECT count(*) FROM {TABLE} WHERE tertiary_temp IS NOT NULL")
    ).scalar()
    log.info("0111 downgrade: the third stage's temperature of %s recipes goes", held)
    op.drop_column(TABLE, "tertiary_temp")
