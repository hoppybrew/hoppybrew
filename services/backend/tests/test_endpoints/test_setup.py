"""The welcome page of a new install (modules/first_run.py): who gets in, and when."""

import logging
from types import SimpleNamespace

import pytest
from fastapi.testclient import TestClient
from starlette.datastructures import URL, Headers

import Database.Models as models
from auth import AUTH_COOKIE_NAME, CSRF_HEADER, authenticate_user, create_access_token
from config import settings
from database import get_db
from main import app
from modules import first_run, install_state
from modules.admin_account import ADMIN_PRESENT, ADMIN_WELCOME, ensure_admin_account
from seeds import demo
from tests.conftest import override_get_db

HOME = "http://192.168.1.20:3010/api"
WHO = {"username": "Anna", "password": "long enough"}


@pytest.fixture
def code(monkeypatch):
    monkeypatch.setattr(settings, "SETUP_PAGE", True)
    monkeypatch.setattr(settings, "AUTH_ENABLED", True)
    return first_run.begin()


@pytest.fixture
def visit(client, code):
    """A browser: where it is, and what it typed in the address bar."""

    def made(address="192.168.1.30", url=HOME, **headers):
        app.dependency_overrides[get_db] = override_get_db
        return TestClient(
            app, base_url=url, client=(address, 50000), headers={CSRF_HEADER: "1", **headers}
        )

    return made


def test_the_first_account_is_the_administrator_and_signed_in(visit, db_session):
    browser = visit()
    assert browser.get("/setup").json() == {"open": True, "code": False}
    made = browser.post("/setup/account", json={**WHO, "username": " Anna "})
    assert made.status_code == 201, made.text
    assert (made.json()["username"], made.json()["role"]) == ("Anna", "admin")
    assert browser.get("/auth/me").json()["username"] == "Anna"
    assert authenticate_user(db_session, "Anna", WHO["password"])
    assert browser.get("/dashboard/summary").json()["install"] == {"demo": False, "welcomed": True}

    # And it was the only one.
    assert browser.get("/setup").json() == {"open": False, "code": False}
    again = visit().post("/setup/account", json={"username": "Boris", "password": "long enough"})
    assert (again.status_code, again.json()["detail"]) == (409, first_run.ALREADY)
    assert visit().post("/setup/restore", json={}).status_code == 409


def test_outside_the_home_network_it_takes_the_code(visit, code):
    browser = visit("203.0.113.9")
    assert browser.get("/setup").json() == {"open": True, "code": True}
    for given, detail in ((None, first_run.CODE_NEEDED), ("ABCD-EFGH-JKLM", first_run.WRONG_CODE)):
        for path in ("/setup/account", "/setup/restore"):
            body = {**(WHO if path.endswith("account") else {}), "code": given}
            answer = browser.post(path, json=body)
            assert (answer.status_code, answer.json()["detail"]) == (403, detail)
    # As people type it.
    typed = f" {code.lower().replace('-', ' ')} "
    assert browser.post("/setup/account", json={**WHO, "code": typed}).status_code == 201


def test_after_an_hour_it_takes_the_code_at_home_too(visit, monkeypatch):
    monkeypatch.setattr(first_run, "_since", first_run._since - first_run.WINDOW - 1)
    assert visit().get("/setup").json() == {"open": True, "code": True}
    assert visit().post("/setup/account", json=WHO).status_code == 403


@pytest.mark.parametrize(
    "address, url, headers, at_home",
    [
        ("127.0.0.1", "http://localhost:3010", {}, True),
        # Docker shows its own address for somebody on this computer.
        ("172.18.0.1", "http://localhost:3010", {}, True),
        ("192.168.1.30", "http://192.168.1.20:3010", {}, True),
        ("::ffff:10.0.0.5", "http://10.0.0.2:3010", {}, True),
        ("fd00::5", "http://[fd00::2]:3010", {}, True),
        ("fe80::1%eth0", "http://brewpi:3010", {}, True),
        ("192.168.1.30", "http://brewpi.local:3010", {}, True),
        # From the internet.
        ("203.0.113.9", "http://192.168.1.20:3010", {}, False),
        ("2001:db9::9", "http://192.168.1.20:3010", {}, False),
        # The visitor's address is hidden: a tunnel, a proxy, a forwarded port.
        ("172.18.0.1", "http://brew.example.com", {}, False),
        ("172.18.0.1", "http://203.0.113.9:3010", {}, False),
        ("172.18.0.1", "http://192.168.1.20:3010", {"X-Forwarded-For": "203.0.113.9"}, False),
        ("172.18.0.1", "http://192.168.1.20:3010", {"CF-Connecting-IP": "203.0.113.9"}, False),
        # The neighbours of a shared internet address.
        ("100.64.0.9", "http://192.168.1.20:3010", {}, False),
        ("testclient", "http://192.168.1.20:3010", {}, False),
        ("192.168.1.30", "http://3232235796:3010", {}, False),
    ],
)
def test_who_is_at_home(address, url, headers, at_home):
    request = SimpleNamespace(
        client=SimpleNamespace(host=address), url=URL(url), headers=Headers(headers)
    )
    assert first_run.at_home(request) is at_home


def test_a_form_on_another_site_makes_no_account(visit, db_session):
    browser = visit()
    del browser.headers[CSRF_HEADER]
    assert browser.post("/setup/account", json=WHO).status_code == 403
    assert browser.post("/setup/restore", json={}).status_code == 403
    assert db_session.query(models.Users).count() == 0


@pytest.mark.parametrize(
    "wrong", [{"username": "  "}, {"username": "x" * 51}, {"password": "short"}, {"role": "admin"}]
)
def test_what_is_not_an_account(visit, wrong):
    assert visit().post("/setup/account", json={**WHO, **wrong}).status_code == 422


@pytest.mark.parametrize("off", ["SETUP_PAGE", "AUTH_ENABLED"])
def test_without_the_page_there_is_nothing_to_open(visit, monkeypatch, off):
    monkeypatch.setattr(settings, off, False)
    assert visit().get("/setup").json() == {"open": False, "code": False}
    assert visit().post("/setup/account", json=WHO).status_code == 409


def test_an_install_with_accounts_is_never_open(visit, db_session):
    db_session.add(models.Users(username="old", email="o@example.com", hashed_password="x"))
    db_session.commit()
    assert visit().get("/setup").json()["open"] is False
    assert visit().post("/setup/account", json=WHO).status_code == 409


def test_looking_around_first(visit, db_session):
    browser = visit()
    taken = browser.post("/setup/account", json={**WHO, "username": "demo-brewer", "demo": True})
    assert taken.status_code == 409
    assert browser.post("/setup/account", json={**WHO, "demo": True}).status_code == 201
    assert demo.demo_present(db_session)
    assert browser.get("/dashboard/summary").json()["install"]["demo"] is True

    assert browser.delete("/demo").status_code == 204
    assert not demo.demo_present(db_session)
    assert [name for name, in db_session.query(models.Users.username)] == ["Anna"]
    assert install_state.get_marker(db_session, first_run.SETUP_DONE)
    # Again, from the dashboard; and not twice.
    assert browser.post("/demo").status_code == 204
    assert browser.post("/demo").status_code == 409


def test_an_example_that_fails_leaves_the_account(visit, db_session, monkeypatch):
    def fails(db, **_):
        db.add(models.Recipes(name="[Demo] Half"))
        db.flush()
        raise RuntimeError("no")

    monkeypatch.setattr(demo, "seed_demo", fails)
    assert visit().post("/setup/account", json={**WHO, "demo": True}).status_code == 201
    assert db_session.query(models.Recipes).count() == 0
    assert db_session.query(models.Users).count() == 1


def test_the_example_is_an_administrators(visit, db_session):
    db_session.add(
        models.Users(username="b", email="b@example.com", hashed_password="x", role="brewer")
    )
    db_session.commit()
    browser = visit(Authorization=f"Bearer {create_access_token({'sub': 'b'})}")
    assert browser.post("/demo").status_code == 403
    assert browser.delete("/demo").status_code == 403


def test_the_restore_pass_is_nobodys_session(visit):
    browser = visit()
    assert browser.post("/setup/restore", json={}).status_code == 204
    token = browser.cookies[AUTH_COOKIE_NAME]
    assert first_run.is_restore_pass(token)
    for path in ("/auth/me", "/recipes", "/users", "/backup"):
        assert browser.get(path).status_code == 401, path
    assert not first_run.is_restore_pass(create_access_token({"sub": "Anna"}))
    assert not first_run.is_restore_pass(create_access_token({"sub": "x", "setup": "restore"}))
    assert not first_run.is_restore_pass("nonsense")


def test_the_start_says_where_to_go_and_keeps_the_code_out_of_the_log_file(db_session, code, caplog):
    logger = logging.getLogger("test-first-run")
    with caplog.at_level(logging.WARNING, logger=logger.name):
        state = ensure_admin_account(db_session, settings, auth_enforced=True, logger=logger)
    assert state == ADMIN_WELCOME
    assert db_session.query(models.Users).count() == 0
    (record,) = caplog.records
    assert record.console_only is True
    assert first_run._code in record.getMessage() and first_run._code != code

    db_session.add(
        models.Users(username="Anna", email="a@example.com", hashed_password="x", role="admin")
    )
    db_session.commit()
    assert ensure_admin_account(db_session, settings, auth_enforced=True) == ADMIN_PRESENT


def test_a_password_in_the_settings_still_wins(db_session, code, monkeypatch):
    monkeypatch.setattr(settings, "ADMIN_PASSWORD", "from the settings")
    assert ensure_admin_account(db_session, settings, auth_enforced=True) == "seeded"
    assert not first_run.is_open(db_session)
