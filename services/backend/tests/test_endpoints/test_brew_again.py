"""Brew again: what was changed last time, the new recipe, and the profiles (#184)."""

import pytest

import Database.Models as models

PROFILES = ("equipment_id", "mash_profile_id", "water_profile_id", "fermentation_profile_id")


@pytest.fixture
def world(client, db_session):
    """A recipe, and a batch of it in planning with every kind of profile."""
    recipe = models.Recipes(
        name="House Pale", version=1, type="All Grain", brewer="Tester", batch_size=20.0,
        boil_size=25.0, boil_time=60, efficiency=72.0, og=1.050, fg=1.010, ibu=33.0, est_color=7.0,
    )
    recipe.fermentables = [
        models.RecipeFermentable(name="Pale Malt", type="Grain", color=3.0, amount=4.5),
        models.RecipeFermentable(name="Crystal 120", type="Grain", color=60.0, amount=0.25),
    ]
    recipe.hops = [
        models.RecipeHop(name="Magnum", alpha=12.0, amount=20.0, use="Boil", time=60, form="Pellet"),
        models.RecipeHop(name="Citra", alpha=13.0, amount=60.0, use="Dry Hop", time=4320, form="Pellet"),
    ]
    recipe.yeasts = [models.RecipeYeast(name="US-05", type="Ale", form="Dry", amount=1.0)]
    recipe.miscs = [
        models.RecipeMisc(name="Gypsum", type="Water Agent", use="Mash", amount=4.0, time=60, amount_is_weight=True),
    ]
    pot = models.EquipmentProfiles(name="20 L kettle")
    mash = models.MashProfiles(name="Single step")
    water = models.WaterProfiles(name="Pale and hoppy", profile_type="target")
    ferment = models.FermentationProfiles(name="Ale, 19 °C")
    db_session.add_all([recipe, pot, mash, water, ferment])
    db_session.commit()
    made = client.post("/batches", json={
        "recipe_id": recipe.id, "batch_name": "House Pale", "batch_number": 12, "batch_size": 20,
        "brewer": "Tester", "brew_date": "2026-03-14", "equipment_id": pot.id, "mash_profile_id": mash.id,
        "water_profile_id": water.id, "fermentation_profile_id": ferment.id,
        "yeast_calc_settings": {"pitchRate": 0.75},
    })
    assert made.status_code in (200, 201), made.text
    return {"recipe": recipe.id, "batch": made.json()["id"]}


def _status(client, batch, status):
    answer = client.put(f"/batches/{batch}/status", json={"status": status})
    assert answer.status_code == 200, answer.text


def _brew(client, db, world, change=True):
    """Brew it; with ``change``: more malt, no crystal, more Citra, Irish moss."""
    batch = world["batch"]
    if change:
        row = db.get(models.Batches, batch)
        for malt in list(row.inventory_fermentables):
            if malt.name == "Pale Malt":
                malt.amount = 4.8
            else:
                db.delete(malt)
        next(h for h in row.inventory_hops if h.name == "Citra").amount = 90
        db.add(models.InventoryMisc(
            name="Irish Moss", type="Fining", use="Boil", amount=2.5, time=15,
            amount_is_weight=True, batch_id=batch, display_amount="", display_time="",
        ))
        db.commit()
    _status(client, batch, "brewing")
    db.expire_all()


def _look(client, world):
    answer = client.get(f"/batches/{world['batch']}/brew-again")
    assert answer.status_code == 200, answer.text
    return answer.json()


def _make(client, world, amounts, name):
    return client.post(
        f"/batches/{world['batch']}/brew-again/recipe", json={"amounts": amounts, "name": name}
    )


def _start(client, recipe_id, **more):
    answer = client.post("/batches", json={
        "recipe_id": recipe_id, "batch_name": "Again", "batch_number": 13, "batch_size": 20,
        "brewer": "Tester", "brew_date": "2026-12-26", **more,
    })
    assert answer.status_code in (200, 201), answer.text
    return answer.json()["id"]


def test_a_batch_in_planning_is_not_brewed_yet(client, world):
    for answer in (client.get(f"/batches/{world['batch']}/brew-again"), _make(client, world, "brewed", "X")):
        assert answer.status_code == 409
        assert answer.json()["detail"] == "This batch has not been brewed yet."
    assert client.get("/batches/99999/brew-again").status_code == 404


def test_what_was_changed_and_what_comes_along(client, db_session, world):
    _brew(client, db_session, world)
    seen = _look(client, world)
    assert [
        (c["kind"], c["name"], c["planned"] and c["planned"]["amount"], c["brewed"] and c["brewed"]["amount"])
        for c in seen["changes"]
    ] == [
        ("fermentable", "Pale Malt", 4.5, 4.8),
        ("fermentable", "Crystal 120", 0.25, None),
        ("hop", "Citra", 60, 90),
        ("misc", "Irish Moss", None, 2.5),
    ]
    assert [c["brewed"]["unit"] for c in seen["changes"] if c["brewed"]] == ["kg", "g", "g"]
    assert [(p["what"], p["name"]) for p in seen["comes_along"]] == [
        ("equipment", "20 L kettle"), ("mash", "Single step"), ("water", "Pale and hoppy"),
        ("source_water", "Reverse Osmosis (RO)"), ("fermentation", "Ale, 19 °C"),
    ]
    assert seen["profiles"]["yeast_calc_settings"] == {"pitchRate": 0.75}
    assert seen["original"] == {"id": world["recipe"], "name": "House Pale"}
    assert (seen["batch_number"], seen["next_batch_number"], seen["original_edited_since"]) == (12, 13, False)


def test_brewed_as_the_recipe_says(client, db_session, world):
    _brew(client, db_session, world, change=False)
    assert _look(client, world)["changes"] == []


def test_a_time_nobody_wrote_down_is_no_change(client, db_session, world):
    _brew(client, db_session, world, change=False)
    snapshot = db_session.get(models.Batches, world["batch"]).recipe
    snapshot.miscs[0].time = None
    snapshot.hops[0].alpha = None
    db_session.commit()
    assert _look(client, world)["changes"] == []
    snapshot.hops[0].alpha, snapshot.hops[0].time = 12.4, 45
    db_session.commit()
    assert [(c["brewed"]["alpha"], c["brewed"]["time"]) for c in _look(client, world)["changes"]] == [(12.4, 45)]


def test_another_size_is_the_same_beer(client, db_session, world):
    scaled = client.post(f"/batches/{world['batch']}/scale", json={"target_batch_size": 25})
    assert scaled.status_code == 200, scaled.text
    _brew(client, db_session, world, change=False)
    seen = _look(client, world)
    assert seen["batch_size"] == 25
    # The yeast and what does not follow the size may differ; malt and hops do not.
    assert [c for c in seen["changes"] if c["kind"] in ("fermentable", "hop")] == []


def test_an_edited_recipe_is_mentioned(client, db_session, world):
    _brew(client, db_session, world, change=False)
    recipe = db_session.get(models.Recipes, world["recipe"])
    batch = db_session.get(models.Batches, world["batch"])
    batch.created_at = batch.created_at.replace(year=2025)
    recipe.fermentables[0].amount = 5.0
    db_session.commit()
    seen = _look(client, world)
    assert seen["original_edited_since"] is True
    assert [(c["planned"]["amount"], c["brewed"]["amount"]) for c in seen["changes"]] == [(5.0, 4.5)]


def test_the_recipe_as_brewed(client, db_session, world):
    _brew(client, db_session, world)
    answer = _make(client, world, "brewed", " House Pale, batch 12 ")
    assert answer.status_code == 201, answer.text
    recipe = answer.json()
    assert recipe["name"] == "House Pale, batch 12" and recipe["is_batch"] is False
    assert {m["name"]: m["amount"] for m in recipe["fermentables"]} == {"Pale Malt": 4.8}
    assert {h["name"]: h["amount"] for h in recipe["hops"]} == {"Magnum": 20, "Citra": 90}
    assert recipe["made_from"]["id"] == world["recipe"]
    assert recipe["made_from_batch"]["id"] == world["batch"]
    assert recipe["made_from_batch"]["batch_number"] == 12
    # The old recipe stays as it is, and the name is taken now.
    old = client.get(f"/recipes/{world['recipe']}").json()
    assert {m["name"]: m["amount"] for m in old["fermentables"]} == {"Pale Malt": 4.5, "Crystal 120": 0.25}
    assert old["made_from_batch"] is None
    assert _look(client, world)["recipes_made"] == ["House Pale, batch 12"]
    again = _make(client, world, "brewed", "House Pale, batch 12")
    assert again.status_code == 400 and "already exists" in again.json()["detail"]


def test_a_copy_of_the_original_to_change(client, db_session, world):
    _brew(client, db_session, world)
    recipe = _make(client, world, "original", "House Pale, my version").json()
    assert {m["name"]: m["amount"] for m in recipe["fermentables"]} == {"Pale Malt": 4.5, "Crystal 120": 0.25}
    assert recipe["made_from_batch"]["id"] == world["batch"]


def test_the_profiles_come_along(client, db_session, world):
    _brew(client, db_session, world)
    recipe = _make(client, world, "brewed", "Again").json()["id"]
    first = db_session.get(models.Batches, world["batch"])
    second = db_session.get(models.Batches, _start(client, recipe))
    assert all(getattr(first, field) and getattr(second, field) == getattr(first, field) for field in PROFILES)
    assert second.yeast_calc_settings == {"pitchRate": 0.75}
    # What the request says wins, also when it says none.
    third = db_session.get(models.Batches, _start(client, recipe, mash_profile_id=None))
    assert third.mash_profile_id is None and third.water_profile_id == first.water_profile_id
    # A batch of the original starts bare, as always.
    plain = db_session.get(models.Batches, _start(client, world["recipe"]))
    assert plain.mash_profile_id is None


def test_a_clone_is_not_from_the_batch(client, db_session, world):
    _brew(client, db_session, world)
    recipe = _make(client, world, "brewed", "Again").json()["id"]
    clone = client.post(f"/recipes/{recipe}/clone").json()
    assert clone["made_from_batch"] is None


def test_without_the_original_only_the_brewed_one_is_left(client, db_session, world):
    _brew(client, db_session, world)
    db_session.get(models.Batches, world["batch"]).recipe.origin_recipe_id = None
    db_session.commit()
    seen = _look(client, world)
    assert seen["original"] is None and seen["changes"] == [] and seen["recipe_name"] == "House Pale"
    refused = _make(client, world, "original", "Again")
    assert refused.status_code == 409 and "is gone" in refused.json()["detail"]
    assert _make(client, world, "brewed", "Again").status_code == 201


def test_the_recipe_outlives_the_batch(client, db_session, world):
    _brew(client, db_session, world)
    recipe = _make(client, world, "brewed", "Again").json()["id"]
    gone = client.delete(f"/batches/{world['batch']}")
    assert gone.status_code in (200, 204), gone.text
    db_session.expire_all()
    left = client.get(f"/recipes/{recipe}").json()
    assert left["name"] == "Again" and len(left["hops"]) == 2


@pytest.mark.parametrize("body", [
    {"amounts": "brewed", "name": "  "}, {"amounts": "other", "name": "X"},
    {"amounts": "brewed", "name": "X", "owner_id": 1}, {"name": "X"},
])
def test_a_body_that_says_something_else(client, db_session, world, body):
    _brew(client, db_session, world)
    assert client.post(f"/batches/{world['batch']}/brew-again/recipe", json=body).status_code == 422
