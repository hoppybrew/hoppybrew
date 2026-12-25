"""Secrets from files (config._secret), and the compose file that makes them."""

import re
from pathlib import Path

import pytest

import config

REPO = Path(__file__).resolve().parents[3]


@pytest.fixture
def named(monkeypatch, tmp_path):
    monkeypatch.delenv("SOME_SECRET", raising=False)
    path = tmp_path / "some"
    monkeypatch.setenv("SOME_SECRET_FILE", str(path))
    return path


def test_the_file_is_read_and_a_value_wins(named, monkeypatch):
    named.write_text("from the file\n")
    assert config._secret("SOME_SECRET") == "from the file"
    monkeypatch.setenv("SOME_SECRET", "from the environment")
    assert config._secret("SOME_SECRET") == "from the environment"


def test_without_either_it_is_blank(monkeypatch):
    monkeypatch.delenv("SOME_SECRET", raising=False)
    monkeypatch.delenv("SOME_SECRET_FILE", raising=False)
    assert config._secret("SOME_SECRET") == ""


def test_a_missing_or_empty_file_is_said_so(named):
    with pytest.raises(ValueError, match="SOME_SECRET_FILE"):
        config._secret("SOME_SECRET")
    named.write_text("\n")
    with pytest.raises(ValueError, match="empty"):
        config._secret("SOME_SECRET")


def test_the_one_file_install_has_nothing_to_fill_in():
    text = (REPO / "install" / "compose.yaml").read_text(encoding="utf-8")
    # Every variable has a default.
    assert not re.findall(r"(?<!\$)\$\{\w+(?!\w*:-)[^}]*\}", text)
    for line in (
        'HOPPYBREW_SETUP_PAGE: "true"',
        " DATABASE_PASSWORD_FILE: /secrets/database",
        " POSTGRES_PASSWORD_FILE: /secrets/database",
        " SECRET_KEY_FILE: /secrets/sessions",
    ):
        assert line in text
    # IPv4 on purpose: with IPv6 Docker shows the app its own address instead
    # of the visitor's, and the welcome page could not tell who is at home.
    assert '- "0.0.0.0:${HOPPYBREW_PORT:-3010}:8000"' in text
    version = (REPO / "VERSION").read_text(encoding="utf-8").strip()
    assert f"image: ghcr.io/hoppybrew/hoppybrew:${{HOPPYBREW_TAG:-{version}}}\n" in text
