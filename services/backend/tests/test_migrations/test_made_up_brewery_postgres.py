"""Removing the made-up brewery after somebody has used it, on a real PostgreSQL.

SQLite does not mind a row that points at nothing; PostgreSQL refuses.
"""

from __future__ import annotations

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import text
from sqlalchemy.orm import Session

import Database.Models as models
from database import get_db
from main import app
from modules import batch_service  # noqa: F401 - what the endpoint uses
from seeds import demo

from .test_backup_restore_postgres import (  # noqa: F401 - fixtures
    engine,
    pytestmark,
    ready_made,
    server,
    uploads,
)

NOBODY = [("demo-brewer",), ("demo-viewer",)]


@pytest.fixture
def client(engine):  # noqa: F811
    def session():
        with Session(engine) as db:
            yield db

    before = dict(app.dependency_overrides)
    app.dependency_overrides[get_db] = session
    yield TestClient(app, base_url="http://test/api")
    app.dependency_overrides.clear()
    app.dependency_overrides.update(before)


def test_what_somebody_made_with_it_stays(client, engine, uploads):  # noqa: F811
    assert client.post("/demo").status_code == 204
    with Session(engine) as db:
        recipe = db.query(models.Recipes).filter(
            models.Recipes.name.startswith(demo.DEMO_PREFIX), models.Recipes.is_batch.isnot(True)
        ).first().id
        demo_batch = db.query(models.Batches.id).first()[0]
        gear = db.query(models.EquipmentProfiles.id).first()[0]
        water = db.query(models.WaterProfiles.id).filter(
            models.WaterProfiles.name.startswith(demo.DEMO_PREFIX)
        ).first()[0]

    batch = client.post("/batches", json={
        "recipe_id": recipe, "batch_name": "My first", "batch_number": 1, "batch_size": 20,
        "brewer": "Anna", "brew_date": "2026-12-25T10:00:00Z", "equipment_id": gear,
        "water_profile_id": water,
    })
    assert batch.status_code < 300, batch.text
    mine = batch.json()["id"]
    note = client.post(f"/batches/{demo_batch}/tastings", json={"rating": 4})
    assert note.status_code < 500

    assert client.delete("/demo").status_code == 204
    kept = client.get(f"/batches/{mine}")
    assert kept.status_code == 200, kept.text
    assert kept.json()["batch_name"] == "My first"
    assert client.get("/recipes").json() in ([], {"items": [], "total": 0})
    with engine.connect() as conn:
        users = conn.execute(text('SELECT username FROM "user"')).all()
        assert not set(NOBODY) & {tuple(u) for u in users}
        # The copy it was brewed from, with what is in it.
        name = conn.execute(text(
            "SELECT r.name FROM recipes r JOIN batches b ON b.recipe_id = r.id"
        )).scalar_one()
    assert not name.startswith(demo.DEMO_PREFIX)
    # And the brewery can come again.
    assert client.post("/demo").status_code == 204
    assert client.delete("/demo").status_code == 204
    assert client.get(f"/batches/{mine}").status_code == 200
