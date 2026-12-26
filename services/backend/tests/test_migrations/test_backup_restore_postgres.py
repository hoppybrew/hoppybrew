"""Backup and restore from Settings, on a real PostgreSQL (docs/backup.md).

What matters: everything comes back, a file that is wrong in any way changes
nothing, and nothing in a file is ever run.
"""

from __future__ import annotations

import json
import os
import re
import shutil
import uuid
import zipfile
from datetime import datetime, timedelta, timezone
from types import SimpleNamespace

import pytest
from alembic import command
from fastapi import Depends, FastAPI
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, inspect, text
from sqlalchemy.engine import make_url
from sqlalchemy.orm import Session

import auth
import Database.Models as models
from api.endpoints import backup as api
from config import settings
from database import get_db
from Database.Models.ai_chat import AISettings
from Database.Models.app_settings import AppSettings
from modules import backup as messages
from modules import first_run, install_state
from modules.backup import BackupError, archive, folder, guard, restore
from modules.schema_manager import _alembic_config, ensure_schema

from .chain import chain_head, chain_revisions

POSTGRES_URL = os.getenv("TEST_POSTGRES_URL")
pytestmark = pytest.mark.skipif(
    not POSTGRES_URL, reason="set TEST_POSTGRES_URL to run the backup tests"
)


def _url(name):
    return make_url(POSTGRES_URL).set(database=name, drivername="postgresql+psycopg")


@pytest.fixture(scope="module")
def server():
    admin = create_engine(POSTGRES_URL, isolation_level="AUTOCOMMIT")
    yield admin
    admin.dispose()


@pytest.fixture(scope="module")
def ready_made(server):
    """An empty install to copy: the whole chain of migrations runs only once."""
    name = f"backup_{uuid.uuid4().hex[:12]}"
    with server.connect() as conn:
        conn.execute(text(f'CREATE DATABASE "{name}"'))
    made = create_engine(_url(name))
    try:
        ensure_schema(made)
        made.dispose()
        yield name
    finally:
        made.dispose()
        with server.connect() as conn:
            conn.execute(text(f'DROP DATABASE "{name}" WITH (FORCE)'))


@pytest.fixture
def engine(server, ready_made):
    name = f"backup_{uuid.uuid4().hex[:12]}"
    with server.connect() as conn:
        conn.execute(text(f'CREATE DATABASE "{name}" TEMPLATE "{ready_made}"'))
    made = create_engine(_url(name))
    try:
        yield made
    finally:
        made.dispose()
        with server.connect() as conn:
            conn.execute(text(f'DROP DATABASE "{name}" WITH (FORCE)'))


@pytest.fixture
def uploads(tmp_path, monkeypatch):
    root = tmp_path / "uploads"
    root.mkdir()
    monkeypatch.setattr(settings, "UPLOAD_DIR", str(root))
    return root


def put(root, name, content):
    path = root / name
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(content)


def files(root):
    return {
        p.relative_to(root).as_posix(): p.read_text()
        for p in archive.uploaded_files(root)
    }


def fill(engine, root):
    """A brewery with a bit of everything that is awkward to copy."""
    with Session(engine) as db:
        user = models.Users(
            username="anna", email="anna@example.com", hashed_password="hash", role="admin"
        )
        db.add(user)
        db.flush()
        db.add(models.Recipes(
            name='Pale "Ale", with\nlines, \\N and Žltý kôň', owner_id=user.id, notes="",
        ))
        db.add(models.NotificationSettings(
            user_id=user.id, server_url="https://ntfy.example", access_token="ntfy-secret",
            events={"mash": False},
        ))
        db.add(models.Device(
            name="Float", device_type="ispindel", brewfather_url="https://bf.example?id=secret"
        ))
        db.add(AISettings(id=1, provider="mistral", api_key="ai-secret", enabled=True))
        db.commit()
    put(root, "orders/1/bill.pdf", "bill")
    put(root, "journal/1/a.jpg", "photo")
    put(root, "products/3/x.webp", "shop picture")


def everything(engine):
    """Every row of every table, as text; without the markers a restore leaves."""
    with engine.connect() as conn:
        rows = {
            name: sorted(conn.execute(text(f'SELECT t::text FROM "{name}" t')).scalars())
            for name in archive.model_tables()
        }
    rows.pop("app_settings")
    return rows


def recipe_names(engine):
    with engine.connect() as conn:
        return set(conn.execute(text("SELECT name FROM recipes")).scalars())


def make(engine, tmp_path, root, **options):
    path = tmp_path / f"{uuid.uuid4().hex}.zip"
    archive.write(engine, path, root, **options)
    return path


def change(path, **members):
    """The same backup with other content for some members (None: left out)."""
    out = path.with_name(f"changed-{uuid.uuid4().hex}.zip")
    with zipfile.ZipFile(path) as old, zipfile.ZipFile(out, "w") as new:
        for name in old.namelist():
            content = members.pop(name, old.read(name))
            if content is not None:
                new.writestr(name, content)
        for name, content in members.items():
            new.writestr(name, content)
    return out


def change_manifest(path, **values):
    with zipfile.ZipFile(path) as old:
        manifest = {**json.loads(old.read("manifest.json")), **values}
    return change(path, **{"manifest.json": json.dumps(manifest)})


def test_everything_comes_back_and_the_undo_puts_the_newer_data_back(engine, uploads, tmp_path):
    fill(engine, uploads)
    before, files_before = everything(engine), files(uploads)
    backup = make(engine, tmp_path, uploads)

    with Session(engine) as db:
        db.query(models.Recipes).delete()
        db.add(models.Recipes(name="Newer"))
        db.commit()
    put(uploads, "orders/1/bill.pdf", "changed")
    put(uploads, "recipes/9/new.jpg", "new")
    newer, files_newer = everything(engine), files(uploads)

    restore.run(engine, archive.read(backup))
    assert everything(engine) == before
    assert files(uploads) == files_before
    with engine.connect() as conn:
        assert not conn.execute(text(
            "SELECT count(*) FROM pg_namespace WHERE nspname LIKE 'hoppybrew%'"
        )).scalar()
    # An id is not given out twice, and the schema is the one of this version.
    with Session(engine) as db:
        db.add(models.Recipes(name="Next"))
        db.commit()
        db.query(models.Recipes).filter_by(name="Next").delete()
        db.commit()
    with engine.connect() as conn:
        assert conn.execute(text("SELECT version_num FROM alembic_version")).scalar() == chain_head()
        assert not conn.execute(text(
            "SELECT count(*) FROM pg_constraint WHERE contype = 'f' AND condeferrable"
        )).scalar()

    restore.run(engine)
    assert everything(engine) == newer
    assert files(uploads) == files_newer
    with pytest.raises(BackupError, match="no restore to undo"):
        restore.run(engine)
    assert not folder.work("next").exists() and not folder.work("staging").exists()


def test_the_undo_does_not_ask_for_room_it_does_not_need(engine, uploads, tmp_path, monkeypatch):
    """Its rows go to the database, not to this disk (#156)."""
    fill(engine, uploads)
    backup = make(engine, tmp_path, uploads)
    newer = everything(engine)
    restore.run(engine, archive.read(backup))

    full = shutil.disk_usage(uploads)._replace(free=1000)
    monkeypatch.setattr(archive.shutil, "disk_usage", lambda _path: full)
    with pytest.raises(BackupError) as refused:
        archive.read(backup)
    assert refused.value.status == 507
    restore.run(engine)
    assert everything(engine) == newer


def test_the_file_has_no_keys_and_the_same_install_keeps_its_own(engine, uploads, tmp_path):
    fill(engine, uploads)
    backup = make(engine, tmp_path, uploads)
    with zipfile.ZipFile(backup) as zipped:
        whole = b"".join(zipped.read(n) for n in zipped.namelist())
    assert b"secret" not in whole
    restore.run(engine, archive.read(backup))
    with Session(engine) as db:
        assert db.query(AISettings).one().api_key == "ai-secret"
        assert db.query(models.NotificationSettings).one().access_token == "ntfy-secret"
        assert db.query(models.Device).one().brewfather_url.endswith("secret")


def test_a_key_never_follows_to_another_address(engine, uploads, tmp_path):
    fill(engine, uploads)
    with Session(engine) as db:
        row = db.query(AISettings).one()
        row.provider, row.base_url = "compatible", "https://elsewhere.example"
        db.query(models.NotificationSettings).one().server_url = "https://other.example"
        db.commit()
    backup = make(engine, tmp_path, uploads)
    with Session(engine) as db:
        row = db.query(AISettings).one()
        row.provider, row.base_url = "mistral", None
        db.query(models.NotificationSettings).one().server_url = "https://ntfy.example"
        db.commit()
    restore.run(engine, archive.read(backup))
    with Session(engine) as db:
        assert db.query(AISettings).one().api_key is None
        assert db.query(models.NotificationSettings).one().access_token is None
    # The undo brings the keys back as well: they never left the server.
    restore.run(engine)
    with Session(engine) as db:
        assert db.query(AISettings).one().api_key == "ai-secret"


def test_without_shop_pictures_the_ones_here_stay(engine, uploads, tmp_path):
    fill(engine, uploads)
    backup = make(engine, tmp_path, uploads, product_pictures=False)
    put(uploads, "products/3/y.webp", "another")
    put(uploads, "journal/1/b.jpg", "later")
    restore.run(engine, archive.read(backup))
    assert files(uploads) == {
        "orders/1/bill.pdf": "bill", "journal/1/a.jpg": "photo",
        "products/3/x.webp": "shop picture", "products/3/y.webp": "another",
    }
    restore.run(engine)
    assert files(uploads)["journal/1/b.jpg"] == "later"


def test_the_undo_on_a_new_install_leaves_nothing_of_the_backup(engine, uploads, tmp_path):
    fill(engine, uploads)
    backup = make(engine, tmp_path, uploads)
    for name in ("products", "orders", "journal"):
        shutil.rmtree(uploads / name)
    restore.run(engine, archive.read(backup))
    assert files(uploads)["products/3/x.webp"] == "shop picture"
    restore.run(engine)
    assert files(uploads) == {}


@pytest.mark.parametrize("table, damage", [
    ("recipes", lambda csv: csv + b"1,2\n"),  # A row that is too short.
    ("recipes", lambda csv: csv.split(b"\n")[0] + b"\n"),  # Rows are missing.
    ("notification_settings", lambda csv: csv.replace(b"\n1,1,", b"\n1,999,")),  # No such user.
])
def test_a_wrong_file_changes_nothing(engine, uploads, tmp_path, table, damage):
    fill(engine, uploads)
    backup = make(engine, tmp_path, uploads)
    with zipfile.ZipFile(backup) as zipped:
        rows = zipped.read(f"data/{table}.csv")
    assert damage(rows) != rows
    wrong = change(backup, **{f"data/{table}.csv": damage(rows)})
    before, files_before = everything(engine), files(uploads)
    with pytest.raises(BackupError, match="damaged"):
        restore.run(engine, archive.read(wrong))
    assert everything(engine) == before
    assert files(uploads) == files_before
    assert not folder.work("next").exists() and not folder.work("previous").exists()


def test_a_file_that_breaks_off_is_damaged(engine, uploads, tmp_path):
    fill(engine, uploads)
    backup = make(engine, tmp_path, uploads)
    half = tmp_path / "half.zip"
    half.write_bytes(backup.read_bytes()[: backup.stat().st_size // 2])
    with pytest.raises(BackupError, match="damaged"):
        archive.read(half)
    flipped = bytearray(backup.read_bytes())
    at = flipped.index(b"photo")
    flipped[at] ^= 1
    half.write_bytes(bytes(flipped))
    with pytest.raises(BackupError, match="damaged"):
        archive.read(half)


def test_what_is_not_a_backup_is_called_that(engine, uploads, tmp_path):
    path = tmp_path / "x.zip"
    path.write_text("hello")
    with pytest.raises(BackupError, match="not a HoppyBrew backup"):
        archive.read(path)
    with zipfile.ZipFile(path, "w") as other:
        other.writestr("holiday.jpg", "x")
    with pytest.raises(BackupError, match="not a HoppyBrew backup"):
        archive.read(path)
    backup = make(engine, tmp_path, uploads)
    for newer in ({"revision": "9999_later"}, {"format_version": 2}):
        with pytest.raises(BackupError, match=r"newer HoppyBrew \(99\.0\.0\)"):
            archive.read(change_manifest(backup, app_version="99.0.0", **newer))


@pytest.mark.parametrize("name", [
    "files/../../evil", "files/.backup/previous/state.json", "files//etc/passwd",
    "files/a\\..\\b", "files/", "elsewhere.txt", "/etc/passwd",
])
def test_no_file_lands_outside_the_uploads(engine, uploads, tmp_path, name):
    backup = make(engine, tmp_path, uploads)
    with pytest.raises(BackupError, match="damaged"):
        archive.read(change(backup, **{name: "x"}))


def test_a_table_or_column_the_schema_does_not_have_is_refused(engine, uploads, tmp_path):
    fill(engine, uploads)
    before = everything(engine)
    backup = make(engine, tmp_path, uploads)
    with zipfile.ZipFile(backup) as zipped:
        tables = json.loads(zipped.read("manifest.json"))["tables"]
    evil = 'recipes" (name) FROM PROGRAM \'touch /tmp/x\'; --'
    for wrong, extra in (
        ({**tables, evil: {"columns": ["name"], "rows": 0}}, {f"data/{evil}.csv": "name\n"}),
        ({**tables, "recipes": {"columns": ['name"; DROP TABLE batches; --'], "rows": 1}}, {}),
        ({k: v for k, v in tables.items() if k != "batches"}, {"data/batches.csv": None}),
    ):
        path = change(change_manifest(backup, tables=wrong), **extra)
        with pytest.raises(BackupError, match="damaged"):
            restore.run(engine, archive.read(path))
        assert everything(engine) == before


def test_a_backup_of_an_older_schema_is_upgraded(engine, uploads, tmp_path):
    """What a backup of the previous schema will be once there is a next one."""
    fill(engine, uploads)
    backup = make(engine, tmp_path, uploads)
    previous = chain_revisions()[-2]
    with engine.begin() as conn:
        command.downgrade(_alembic_config(conn), previous)
        look = inspect(conn)
        columns = {t: {c["name"] for c in look.get_columns(t)} for t in look.get_table_names()}
    with zipfile.ZipFile(backup) as zipped:
        manifest = json.loads(zipped.read("manifest.json"))
    if any(set(t["columns"]) != columns.get(n) for n, t in manifest["tables"].items()):
        # The newest revision changed a table: write what that schema had.
        manifest["revision"] = previous
        data = {}
        with engine.connect() as conn:
            cursor = conn.connection.driver_connection.cursor()
            tables = {}
            for name in set(columns) - {"alembic_version"}:
                picked = sorted(columns[name])
                quoted = ", ".join(f'"{c}"' for c in picked)
                with cursor.copy(
                    f'COPY (SELECT {quoted} FROM "{name}") TO STDOUT WITH (FORMAT csv, HEADER true)'
                ) as copy:
                    data[f"data/{name}.csv"] = b"".join(bytes(b) for b in copy)
                tables[name] = {"columns": picked, "rows": cursor.rowcount}
        manifest["tables"] = tables
        backup = change(backup, **data, **{"manifest.json": json.dumps(manifest)})
    names = recipe_names(engine)
    ensure_schema(engine)
    restore.run(engine, archive.read(backup))
    assert recipe_names(engine) == names
    with engine.connect() as conn:
        assert conn.execute(text("SELECT version_num FROM alembic_version")).scalar() == chain_head()


def test_a_table_the_app_does_not_know_stays(engine, uploads, tmp_path):
    fill(engine, uploads)
    backup = make(engine, tmp_path, uploads)
    with engine.begin() as conn:
        conn.execute(text("CREATE TABLE plugin_notes (id serial PRIMARY KEY, note text)"))
        conn.execute(text("INSERT INTO plugin_notes (note) VALUES ('mine')"))
    restore.run(engine, archive.read(backup))
    with engine.connect() as conn:
        assert conn.execute(text("SELECT note FROM plugin_notes")).scalar() == "mine"


@pytest.mark.parametrize("moved", ["nothing", "out", "all"])
@pytest.mark.parametrize("saved", [False, True])
def test_a_server_that_stops_in_the_middle_ends_up_with_one_of_the_two(
    engine, uploads, tmp_path, monkeypatch, moved, saved
):
    if saved and moved != "all":
        pytest.skip("the files are moved before the data is saved")
    fill(engine, uploads)
    backup = make(engine, tmp_path, uploads)
    with Session(engine) as db:
        db.query(models.Recipes).delete()
        db.commit()
    put(uploads, "orders/1/bill.pdf", "changed")
    put(uploads, "recipes/9/new.jpg", "new")
    data, uploaded = everything(engine), files(uploads)

    class PowerCut(BaseException):
        pass

    def cut(*_, **__):
        raise PowerCut

    real = folder.swap
    if saved:
        monkeypatch.setattr(folder, "finish", cut)
    else:
        def partly(incoming, *, product_pictures):
            if moved == "all":
                real(incoming, product_pictures=product_pictures)
            elif moved == "out":
                real(folder.make("staging", "none"), product_pictures=product_pictures)
                plan = json.loads(folder.work("next", "plan.json").read_text())
                plan.update(incoming="staging", **{"in": folder._names(incoming)})
                folder.work("next", "plan.json").write_text(json.dumps(plan))
            cut()

        monkeypatch.setattr(folder, "swap", partly)
    monkeypatch.setattr(folder, "give_up", cut)
    monkeypatch.setattr(restore, "_saved", lambda *_: False)
    with pytest.raises(PowerCut):
        restore.run(engine, archive.read(backup))
    monkeypatch.undo()
    monkeypatch.setattr(settings, "UPLOAD_DIR", str(uploads))

    restore.recover(engine)
    assert not folder.work("next").exists() and not folder.work("staging").exists()
    if saved:
        assert files(uploads)["orders/1/bill.pdf"] == "bill"
        restore.run(engine)
    assert everything(engine) == data
    assert files(uploads) == uploaded


def test_somebody_who_is_still_writing_is_waited_for_and_then_nothing_changes(
    engine, uploads, tmp_path, monkeypatch
):
    fill(engine, uploads)
    contents = archive.read(make(engine, tmp_path, uploads))
    before = everything(engine)
    real = restore.text
    monkeypatch.setattr(restore, "text", lambda q: real(q.replace("'15s'", "'200ms'")))
    with engine.connect() as other:
        other.execute(text("INSERT INTO recipes (name) VALUES ('half')"))
        with pytest.raises(BackupError, match="busy") as refused:
            restore.run(engine, contents)
    assert refused.value.status == 503
    assert everything(engine) == before
    # Somebody who is only reading is no reason to wait.
    monkeypatch.undo()
    monkeypatch.setattr(settings, "UPLOAD_DIR", str(uploads))
    monkeypatch.setattr(restore, "_discard", lambda *_: None)
    with engine.connect() as other:
        other.execute(text("SELECT count(*) FROM recipes"))
        restore.run(engine, contents)


def test_a_restore_takes_few_locks_at_a_time(engine, uploads, tmp_path, monkeypatch):
    """A standard PostgreSQL has about 6,400 for everybody; the app's first
    start needs some 2,300 of them, and a restore should not need more."""
    fill(engine, uploads)
    contents = archive.read(make(engine, tmp_path, uploads))
    seen = []

    def count(real):
        def counted(*args, **kwargs):
            result = real(*args, **kwargs)
            with engine.connect() as other:
                seen.append(other.execute(text(
                    "SELECT count(*) FROM pg_locks l JOIN pg_stat_activity a USING (pid)"
                    " WHERE a.datname = current_database()"
                )).scalar_one())
            return result
        return counted

    monkeypatch.setattr(restore, "_load", count(restore._load))
    monkeypatch.setattr(restore.command, "upgrade", count(restore.command.upgrade))
    monkeypatch.setattr(folder, "swap", count(folder.swap))
    restore.run(engine, contents)
    assert len(seen) == 4
    assert max(seen) < 3000, seen


# -- Through the API -----------------------------------------------------------


@pytest.fixture
def client(engine, uploads, monkeypatch):
    app = FastAPI()
    app.include_router(
        api.router, prefix="/api", dependencies=[Depends(auth.require_admin_if_auth_enabled)]
    )
    app.include_router(
        api.uploads, prefix="/api", dependencies=[Depends(api.admin_or_welcome_page)]
    )
    app.add_middleware(guard.RestoreGate)

    def session():
        with Session(engine) as db:
            yield db

    app.dependency_overrides[get_db] = session
    monkeypatch.setattr(settings, "AUTH_ENABLED", True)
    fill(engine, uploads)
    token = auth.create_access_token({"sub": "anna"})
    with TestClient(app, headers={"Authorization": f"Bearer {token}"}) as made:
        yield made


def send(client, content, piece=5000):
    made = client.post("/api/backup/uploads", json={"size": len(content)}).json()
    url = f"/api/backup/uploads/{made['id']}"
    received = 0
    while received < len(content):
        part = content[received:received + piece]
        received = client.put(url, params={"offset": received}, content=part).json()["received"]
    return url


def test_download_upload_look_restore_undo(client, engine, uploads):
    status = client.get("/api/backup").json()
    assert status["supported"] and status["last_backup_at"] is None and status["undo"] is None
    assert status["product_pictures_size"] == len("shop picture")

    ready = client.post("/api/backup", json={"product_pictures": True}).json()
    # Made is not downloaded yet.
    assert client.get("/api/backup").json()["last_backup_at"] is None
    answer = client.get(f"/api/backup/files/{ready['id']}")
    assert len(answer.content) == ready["size"]
    assert re.search(r'filename="hoppybrew-\d{4}-\d\d-\d\d\.zip"', answer.headers["content-disposition"])
    assert client.get("/api/backup").json()["last_backup_at"]

    with Session(engine) as db:
        db.query(models.Recipes).delete()
        # The copy a batch keeps: it counts for the batch, not as a recipe.
        db.add(models.Recipes(name="Copy", is_batch=True))
        # As if no backup had been made here yet.
        db.query(AppSettings).filter_by(id=install_state.INSTALL_STATE_ID).delete()
        db.commit()
    url = send(client, answer.content)
    # The same piece again, after a lost answer: not written twice.
    again = client.put(url, params={"offset": 0}, content=answer.content[:100]).json()
    assert again["received"] == len(answer.content)
    found = client.get(url).json()
    assert (found["contents"]["recipes"], found["now"]["recipes"]) == (1, 0)
    assert found["admins"] == ["anna"] and found["you_stay"]

    assert client.post(f"{url}/restore").json() == {"you_stay": True}
    assert len(recipe_names(engine)) == 1
    status = client.get("/api/backup").json()
    offer = status["undo"]
    assert status["last_backup_at"]  # The one just restored.
    until = datetime.fromisoformat(offer["until"]) - datetime.now(timezone.utc)
    assert timedelta(days=6) < until <= timedelta(days=7)
    assert client.get(url).status_code == 404  # Used, so gone.

    assert client.post("/api/backup/undo").json() == {"you_stay": True}
    assert recipe_names(engine) == {"Copy"}
    status = client.get("/api/backup").json()
    assert status["undo"] is None and status["last_backup_at"] is None


def test_a_backup_nobody_could_sign_in_with_is_refused_and_dropped(client, engine, tmp_path, uploads):
    with engine.begin() as conn:
        conn.execute(text("UPDATE \"user\" SET role = 'viewer'"))
    backup = make(engine, tmp_path, uploads)
    with engine.begin() as conn:
        conn.execute(text("UPDATE \"user\" SET role = 'admin'"))
    url = send(client, backup.read_bytes())
    answer = client.get(url)
    assert (answer.status_code, answer.json()["detail"]) == (422, messages.NO_ADMIN)
    assert client.get(url).status_code == 404


def test_a_full_disk_keeps_the_file_that_was_sent(client, engine, tmp_path, uploads, monkeypatch):
    """#170: it was dropped, though nothing was wrong with it."""
    url = send(client, make(engine, tmp_path, uploads).read_bytes())
    with monkeypatch.context() as full:
        full.setattr(archive.shutil, "disk_usage", lambda _: SimpleNamespace(free=0))
        assert client.get(url).status_code == 507
    assert client.get(url).status_code == 200


def test_an_earlier_backup_can_still_be_downloaded_unless_the_disk_is_full(client, monkeypatch):
    """#171: the next backup deleted it at once."""
    def make_one():
        answer = client.post("/api/backup", json={"product_pictures": False})
        return answer.status_code, f"/api/backup/files/{answer.json().get('id')}"

    first, second = make_one()[1], make_one()[1]
    assert [client.get(url).status_code for url in (first, second)] == [200, 200]

    # Room for one only: the new one goes before the old ones.
    write, tries = archive.write, []

    def full_at_first(*args, **kwargs):
        tries.append(1)
        if len(tries) == 1:
            raise OSError(28, "No space left on device")
        return write(*args, **kwargs)

    monkeypatch.setattr(archive, "write", full_at_first)
    status, third = make_one()
    assert status == 201
    assert [client.get(url).status_code for url in (first, second, third)] == [404, 404, 200]


def test_somebody_who_is_not_in_the_backup_is_told_who_is(client, engine, tmp_path, uploads):
    with engine.begin() as conn:
        conn.execute(text("UPDATE \"user\" SET username = 'boris'"))
    backup = make(engine, tmp_path, uploads)
    with engine.begin() as conn:
        conn.execute(text("UPDATE \"user\" SET username = 'anna'"))
    url = send(client, backup.read_bytes())
    found = client.get(url).json()
    assert found["admins"] == ["boris"] and not found["you_stay"]
    assert client.post(f"{url}/restore").json() == {"you_stay": False}
    assert client.get("/api/backup").status_code == 401


def test_the_welcome_page_restores_without_an_account(client, engine, tmp_path, uploads, monkeypatch):
    backup = make(engine, tmp_path, uploads)
    monkeypatch.setattr(settings, "SETUP_PAGE", True)
    first_run.begin()
    visitor = {"Authorization": f"Bearer {auth.create_access_token(first_run.RESTORE_PASS)}"}
    # Not while there is an account.
    refused = client.post("/api/backup/uploads", json={"size": 10}, headers=visitor)
    assert refused.status_code == 401

    with Session(engine) as db:
        for table in reversed(models.Users.metadata.sorted_tables):
            db.execute(table.delete())
        db.commit()
    client.headers.update(visitor)
    url = send(client, backup.read_bytes())
    found = client.get(url).json()
    assert found["admins"] == ["anna"] and not found["you_stay"]
    # Only this: the rest of the card is an administrator's.
    assert client.get("/api/backup").status_code == 401
    assert client.post("/api/backup", json={}).status_code == 401

    answer = client.post(f"{url}/restore")
    assert answer.json() == {"you_stay": False}
    assert "Max-Age=0" in answer.headers["set-cookie"]
    assert len(recipe_names(engine)) == 1
    # Undoing it would leave an install without an account.
    assert folder.read_state("previous") is None
    assert client.post("/api/backup/uploads", json={"size": 10}).status_code == 401


def test_limits_and_wrong_names(client, monkeypatch):
    monkeypatch.setattr(settings, "MAX_BACKUP_SIZE", 1000)
    assert client.post("/api/backup/uploads", json={"size": 1001}).status_code == 413
    made = client.post("/api/backup/uploads", json={"size": 1000}).json()
    url = f"/api/backup/uploads/{made['id']}"
    assert client.put(url, params={"offset": 0}, content=b"x" * 1001).status_code == 413
    for name in ("..%2F..%2Fx", "x", "0" * 32):
        assert client.get(f"/api/backup/uploads/{name}").status_code == 404
        assert client.get(f"/api/backup/files/{name}").status_code == 404


def test_one_job_at_a_time_and_nobody_writes_during_a_restore(client):
    with guard.one_job():
        answer = client.post("/api/backup", json={})
        assert (answer.status_code, answer.json()["detail"]) == (409, messages.BUSY)
    with guard.replacing_data():
        answer = client.get("/api/backup")
        assert (answer.status_code, answer.json()["detail"]) == (503, guard.RESTORING)
    assert client.get("/api/backup").status_code == 200


def test_the_marker_row_keeps_its_other_markers(engine, uploads, tmp_path):
    with Session(engine) as db:
        db.merge(AppSettings(id=2, preferences={"demo_seeded_at": "then"}))
        db.commit()
    restore.run(engine, archive.read(make(engine, tmp_path, uploads)))
    with Session(engine) as db:
        kept = db.get(AppSettings, 2).preferences
    assert kept["demo_seeded_at"] == "then" and kept["last_backup_at"] and kept["restore_id"]
