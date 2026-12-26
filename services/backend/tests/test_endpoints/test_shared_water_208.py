"""One row per water, however many recipes were imported with it (#208)."""

import io
import itertools
import json

import Database.Models as models

TAP = {"name": "Default", "calcium": 18, "sodium": 6.004, "bicarbonate": 43, "ph": 8}
PALE = {"name": "Style - Pale Ale", "calcium": 100, "sulfate": 250, "chloride": 50}


_numbers = itertools.count(1)


def _import(client, *waters):
    recipes = [
        {"_id": f"r{n}", "name": f"Beer {n}", "batchSize": 20, "water": water}
        for water, n in zip(waters, _numbers)  # an import skips a name it has
    ]
    export = {
        "_type": "Brewfather_Export_User_1",
        "data": {
            "inventory": {"fermentables": [], "hops": [], "yeasts": [], "miscs": []},
            "profiles": {}, "recipes": recipes, "batches": [],
        },
    }
    files = {"file": ("export.json", io.BytesIO(json.dumps(export).encode()), "application/json")}
    response = client.post("/imports/brewfather", files=files)
    assert response.status_code == 200, response.text


def _waters(db_session):
    return sorted(w.name for w in db_session.query(models.WaterProfiles).filter_by(is_default=False))


def test_recipes_with_the_same_water_share_it(client, db_session):
    _import(client, {"source": TAP, "target": PALE}, {"source": TAP, "target": PALE})
    assert _waters(db_session) == ["Default", "Style - Pale Ale"]
    first, second = db_session.query(models.Recipes).order_by(models.Recipes.id)
    assert first.water_profiles == second.water_profiles
    # Nor does the next import bring it again.
    _import(client, {"source": {**TAP, "ph": None}, "target": PALE})
    assert db_session.query(models.Recipes).count() == 3
    assert _waters(db_session) == ["Default", "Style - Pale Ale"]


def test_another_water_with_the_same_name_gets_a_number(client, db_session):
    _import(client, {"source": TAP}, {"source": {**TAP, "calcium": 31}}, {"source": {**TAP, "calcium": 31}})
    assert _waters(db_session) == ["Default", "Default (2)"]
    # Two styles may ask for the same minerals and are still two choices.
    _import(client, {"target": PALE}, {"target": {**PALE, "name": "Style - IPA"}})
    assert _waters(db_session) == ["Default", "Default (2)", "Style - IPA", "Style - Pale Ale"]


def test_the_recipe_shows_its_water_and_a_batch_starts_with_the_target(client, db_session):
    _import(client, {"source": TAP, "target": PALE})
    recipe = db_session.query(models.Recipes).one()
    shown = client.get(f"/recipes/{recipe.id}").json()["water_profiles"]
    assert [(w["profile_type"], w["name"]) for w in shown] == [
        ("source", "Default"), ("target", "Style - Pale Ale"),
    ]

    own = db_session.query(models.WaterProfiles).filter_by(is_default=True, profile_type="source").one()
    other = models.WaterProfiles(name="Soft", profile_type="target")
    db_session.add(other)
    db_session.commit()
    body = {
        "recipe_id": recipe.id, "batch_name": "One", "batch_number": 1, "batch_size": 20,
        "brewer": "Tester", "brew_date": "2026-12-26T10:00:00",
    }
    batch = client.post("/batches", json=body).json()
    # My own water, and the one the recipe aims for.
    assert batch["source_water_profile_id"] == own.id
    assert batch["target_water_profile_id"] == recipe.target_water_profile_id
    # What is asked for wins, by either name.
    for field in ("target_water_profile_id", "water_profile_id"):
        batch = client.post("/batches", json={**body, field: other.id}).json()
        assert batch[field] == other.id
        assert batch["target_water_profile_id"] in (other.id, None)


def test_a_copy_of_a_recipe_uses_the_same_water(client, db_session):
    _import(client, {"source": TAP, "target": PALE})
    recipe = db_session.query(models.Recipes).one()
    copy = client.post(f"/recipes/{recipe.id}/clone").json()
    assert [w["id"] for w in copy["water_profiles"]] == [w.id for w in recipe.water_profiles]
    client.delete(f"/recipes/{copy['id']}")
    db_session.expire_all()
    assert len(_waters(db_session)) == 2 and len(recipe.water_profiles) == 2
