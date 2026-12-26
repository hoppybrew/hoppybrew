"""Shapes of "Brew again": what was changed last time, and the recipe to make."""

from __future__ import annotations

from datetime import datetime
from typing import Any, Dict, List, Literal, Optional

from pydantic import BaseModel, ConfigDict, Field, field_validator

from Database.Schemas.strict_input import WriteModel

IngredientKind = Literal["fermentable", "hop", "yeast", "misc"]


class IngredientSide(BaseModel):
    """One ingredient line, in the recipe or as it was brewed."""

    amount: Optional[float] = None
    # kg, g, ml or pkg. Null: ``display`` says it ("2 tsp").
    unit: Optional[Literal["kg", "g", "ml", "pkg"]] = None
    display: Optional[str] = None
    use: Optional[str] = None
    time: Optional[float] = None
    alpha: Optional[float] = None


class BrewedChange(BaseModel):
    """``planned`` null: it was added. ``brewed`` null: it was left out."""

    kind: IngredientKind
    name: str
    planned: Optional[IngredientSide] = None
    brewed: Optional[IngredientSide] = None


class ComesAlong(BaseModel):
    """A profile of the batch the next one starts with."""

    what: Literal["equipment", "mash", "water", "source_water", "target_water", "fermentation"]
    id: int
    name: Optional[str] = None


class RecipeRef(BaseModel):
    id: int
    name: Optional[str] = None

    model_config = ConfigDict(from_attributes=True)


class BrewAgain(BaseModel):
    batch_id: int
    batch_number: Optional[int] = None
    brew_date: Optional[datetime] = None
    batch_size: Optional[float] = None
    brewer: Optional[str] = None
    recipe_name: Optional[str] = None
    # The recipe it was brewed from. Null when that was deleted since: only
    # the recipe as brewed is left then.
    original: Optional[RecipeRef] = None
    # The original was edited after this batch was made, so a change below may
    # be the recipe's.
    original_edited_since: bool = False
    changes: List[BrewedChange] = Field(default_factory=list)
    comes_along: List[ComesAlong] = Field(default_factory=list)
    # Everything the next batch starts with, as POST /batches takes it.
    profiles: Dict[str, Any] = Field(default_factory=dict)
    next_batch_number: int = 1
    # Names of recipes already made from this batch, so the next gets another.
    recipes_made: List[str] = Field(default_factory=list)


class BrewAgainRecipe(WriteModel):
    """``brewed``: with the amounts of the batch. ``original``: a copy to change."""

    amounts: Literal["brewed", "original"]
    name: str = Field(min_length=1, max_length=255)

    @field_validator("name")
    @classmethod
    def _named(cls, value: str) -> str:
        value = value.strip()
        if not value:
            raise ValueError("Give the recipe a name.")
        return value
