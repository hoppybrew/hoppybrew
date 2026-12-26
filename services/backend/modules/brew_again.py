"""Brew again: a batch that was brewed is the start of the next one (#184).

The new batch starts from the recipe the first was brewed from, or from a new
recipe with the amounts that really went in. The profiles are the batch's, not
the recipe's, so they are handed on here (``batch_service.PROFILE_FIELDS``).

``look`` writes nothing. ``make_recipe`` stages the new recipe; the router
commits.
"""

from __future__ import annotations

from typing import List, Optional

from sqlalchemy import func
from sqlalchemy.orm import Session

import Database.Models as models
from Database.enums import BatchStatus
from Database.Schemas import brew_again as shapes
from modules import batch_service, recipe_service

#: The recipe's collections, and what one line of each is called.
_KINDS = {
    "fermentables": "fermentable",
    "hops": "hop",
    "yeasts": "yeast",
    "miscs": "misc",
}

#: Alpha acid differs a little from bag to bag and is noted on brew day.
_ALPHA_STEP = 0.05

_PROFILES = (
    ("equipment", "equipment_id", "equipment_profile"),
    ("mash", "mash_profile_id", "mash_profile"),
    ("water", "water_profile_id", "water_profile"),
    ("source_water", "source_water_profile_id", "source_water_profile"),
    ("target_water", "target_water_profile_id", "target_water_profile"),
    ("fermentation", "fermentation_profile_id", "fermentation_profile"),
)


class NotBrewedYet(batch_service.BatchError):
    def __init__(self):
        super().__init__("This batch has not been brewed yet.")


class OriginalGone(batch_service.BatchError):
    def __init__(self):
        super().__init__(
            "The recipe this batch was brewed from is gone. "
            "Start from the recipe as you brewed it."
        )


def _brewed(db: Session, batch_id: int) -> "models.Batches":
    batch = batch_service.get_batch(db, batch_id)
    if batch.status == BatchStatus.PLANNING.value:
        raise NotBrewedYet()
    if batch.recipe is None:
        raise batch_service.BatchHasNoRecipe()
    return batch


def _original(batch: "models.Batches") -> Optional["models.Recipes"]:
    """The recipe it was brewed from; the batch's own recipe is a copy of it."""
    return batch.recipe.origin_recipe if batch.recipe.is_batch else batch.recipe


# --------------------------------------------------------------------------
# What was changed
# --------------------------------------------------------------------------


def _side(kind: str, row, ratio: float = 1.0) -> shapes.IngredientSide:
    if kind == "fermentable":
        unit = "kg"
    elif kind == "hop":
        unit = "g"
    elif kind == "yeast":
        unit = "g" if row.amount_is_weight else "pkg"
    else:
        unit = {True: "g", False: "ml"}.get(row.amount_is_weight)
    return shapes.IngredientSide(
        amount=None if row.amount is None else float(row.amount) * ratio,
        unit=unit,
        display=getattr(row, "display_amount", None) or None if unit is None else None,
        use=getattr(row, "use", None),
        time=getattr(row, "time", None),
        alpha=getattr(row, "alpha", None) if kind == "hop" else None,
    )


def _same_note(planned, brewed, step: float = 0) -> bool:
    """A use, time or alpha that one side does not say is not a change."""
    if planned is None or brewed is None:
        return True
    return planned == brewed or (step > 0 and abs(planned - brewed) < step)


def _same_line(attr: str, planned, brewed, ratio: float) -> bool:
    if ratio != 1.0 and attr in batch_service.SCALED_KINDS:
        same_amount = batch_service.follows_size(
            planned.amount, brewed.amount, ratio, batch_service.SCALED_KINDS[attr]
        )
    else:
        same_amount = batch_service.follows_size(planned.amount, brewed.amount, 1.0, 3)
    return (
        same_amount
        and _same_note(getattr(planned, "use", None), getattr(brewed, "use", None))
        and _same_note(getattr(planned, "time", None), getattr(brewed, "time", None))
        and getattr(planned, "amount_is_weight", None) == getattr(brewed, "amount_is_weight", None)
        and (attr != "hops" or _same_note(planned.alpha, brewed.alpha, _ALPHA_STEP))
    )


def changes(original: "models.Recipes", brewed: "models.Recipes") -> List[shapes.BrewedChange]:
    """What differs between a recipe and how it was brewed, per litre.

    Lines are matched as brew day matches them. A batch of another size has
    other amounts and is still the same beer.
    """
    if original is brewed:
        return []
    ratio = batch_service.size_ratio(brewed, original)
    found = []
    for attr, kind in _KINDS.items():
        _batch_attr, columns, identity = batch_service.SNAPSHOT_KINDS[attr]
        pairs, added, left_out = batch_service.pair_rows(
            getattr(original, attr), getattr(brewed, attr), columns, identity
        )
        scale = ratio if attr in batch_service.SCALED_KINDS else 1.0
        for planned, row in pairs:
            if not _same_line(attr, planned, row, ratio):
                found.append(shapes.BrewedChange(
                    kind=kind, name=row.name or "",
                    planned=_side(kind, planned, scale), brewed=_side(kind, row),
                ))
        found += [
            shapes.BrewedChange(kind=kind, name=row.name or "", brewed=_side(kind, row))
            for row in added
        ]
        found += [
            shapes.BrewedChange(kind=kind, name=row.name or "", planned=_side(kind, row, scale))
            for row in left_out
        ]
    return found


# --------------------------------------------------------------------------
# Looking, and making the recipe
# --------------------------------------------------------------------------


def look(db: Session, batch_id: int) -> shapes.BrewAgain:
    """What the next brew of this batch starts from. Writes nothing."""
    batch = _brewed(db, batch_id)
    original = _original(batch)
    edited = original is not None and original.updated_at is not None and (
        batch.created_at is not None and original.updated_at > batch.created_at
    )
    return shapes.BrewAgain(
        batch_id=batch.id,
        batch_number=batch.batch_number,
        brew_date=batch.brew_date,
        batch_size=batch.batch_size,
        brewer=batch.brewer,
        recipe_name=(original or batch.recipe).name,
        original=original,
        original_edited_since=edited,
        changes=changes(original, batch.recipe) if original else [],
        comes_along=[
            shapes.ComesAlong(what=what, id=getattr(batch, field), name=getattr(batch, relation).name)
            for what, field, relation in _PROFILES
            if getattr(batch, relation) is not None
        ],
        profiles={field: getattr(batch, field) for field in batch_service.PROFILE_FIELDS},
        next_batch_number=(db.query(func.max(models.Batches.batch_number)).scalar() or 0) + 1,
        recipes_made=[
            name for (name,) in db.query(models.Recipes.name)
            .filter(models.Recipes.made_from_batch_id == batch.id)
            .order_by(models.Recipes.id)
            if name
        ],
    )


def make_recipe(
    db: Session, batch_id: int, body: shapes.BrewAgainRecipe, owner_id: Optional[int]
) -> "models.Recipes":
    """A new recipe from the batch, with its ingredient lines. Does not commit."""
    batch = _brewed(db, batch_id)
    original = _original(batch)
    source = batch.recipe if body.amounts == "brewed" else original
    if source is None:
        raise OriginalGone()
    recipe_service.ensure_name_free(db, body.name)
    recipe, _copied = recipe_service.copy_recipe(
        db, source, owner_id, name=body.name,
        made_from_recipe_id=original.id if original else None,
        made_from_batch_id=batch.id,
    )
    return recipe
