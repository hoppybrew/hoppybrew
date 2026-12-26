"""Wine and whisky in the Tasting Journal (#193).

``tastings.beverage_type`` allowed beer and cider. The CHECK is made again with
two more values; no row changes.

Safe to re-run. The downgrade puts the old CHECK back, for which it has to
forget what kind of drink a wine and a whisky was. The entries themselves stay.

Revision ID: 0113_wine_whisky_tastings
Revises: 0112_recipe_from_batch
Create Date: 2026-12-26
"""

import logging

import sqlalchemy as sa
from alembic import op


# revision identifiers, used by Alembic.
revision = "0113_wine_whisky_tastings"
down_revision = "0112_recipe_from_batch"
branch_labels = None
depends_on = None

log = logging.getLogger("alembic.runtime.migration")

CONSTRAINT = "ck_tastings_beverage_type"
BEFORE = ("beer", "cider")
AFTER = ("beer", "cider", "wine", "whisky")


def _allow(drinks) -> None:
    insp = sa.inspect(op.get_bind())
    names = {check["name"] for check in insp.get_check_constraints("tastings")}
    listed = ", ".join(f"'{drink}'" for drink in drinks)
    with op.batch_alter_table("tastings") as batch:
        if CONSTRAINT in names:
            batch.drop_constraint(CONSTRAINT, type_="check")
        batch.create_check_constraint(
            CONSTRAINT, f"beverage_type IS NULL OR beverage_type IN ({listed})"
        )


def upgrade() -> None:
    _allow(AFTER)


def downgrade() -> None:
    forgotten = op.get_bind().execute(
        sa.text("UPDATE tastings SET beverage_type = NULL WHERE beverage_type IN ('wine', 'whisky')")
    ).rowcount
    if forgotten:
        log.warning("0113 downgrade: %d tastings no longer say wine or whisky", forgotten)
    _allow(BEFORE)
