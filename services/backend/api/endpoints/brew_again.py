"""Brew again: a batch that was brewed is the start of the next one.

A thin router over ``modules.brew_again``. Looking is a GET, so a viewer can;
only a writer makes the recipe. The batch itself is ``POST /batches``.
"""

from typing import Optional

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

import Database.Models as models
from auth import owner_id_of, require_writer
from database import get_db
from Database.Schemas.brew_again import BrewAgain, BrewAgainRecipe
from Database.Schemas.recipes import Recipe
from modules import batch_service, brew_again, recipe_service
from utils.http_errors import raise_for_db_write

router = APIRouter()

_HTTP_STATUS = {
    batch_service.BatchNotFound: 404,
    recipe_service.DuplicateRecipeName: 400,
}


def _http_error(exc) -> HTTPException:
    return HTTPException(status_code=_HTTP_STATUS.get(type(exc), 409), detail=exc.detail)


@router.get("/batches/{batch_id}/brew-again", response_model=BrewAgain)
def get_brew_again(batch_id: int, db: Session = Depends(get_db)):
    """What was changed from the recipe last time, and what the next batch starts with.

    Writes nothing. Refused for a batch that is still being planned.
    """
    try:
        return brew_again.look(db, batch_id)
    except batch_service.BatchError as exc:
        raise _http_error(exc)


@router.post("/batches/{batch_id}/brew-again/recipe", response_model=Recipe, status_code=201)
def make_brew_again_recipe(
    batch_id: int,
    body: BrewAgainRecipe,
    db: Session = Depends(get_db),
    current_user: Optional[models.Users] = Depends(require_writer),
):
    """Make a recipe with the amounts of this batch, or a copy of its recipe to change.

    The new recipe belongs to whoever is signed in and links to the batch. A
    batch brewed from it starts with this batch's profiles.
    """
    try:
        recipe = brew_again.make_recipe(db, batch_id, body, owner_id_of(current_user))
        db.commit()
    except (batch_service.BatchError, recipe_service.RecipeError) as exc:
        db.rollback()
        raise _http_error(exc)
    except Exception as exc:
        raise_for_db_write(exc, db, conflict_detail="Could not save this recipe")
    return recipe_service.fetch_recipe(db, recipe.id)
