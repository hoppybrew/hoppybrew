"""The welcome page: a new install's first account, made in the browser.

With ``HOPPYBREW_SETUP_PAGE=true`` (``install/compose.yaml`` sets it) a new
install does not make up an administrator and print the password to the log.
Whoever opens HoppyBrew first chooses a name and a password. So the page must
not be anybody's who happens to reach it:

- without a code it works only from the home network, and only in the first hour
  after HoppyBrew started;
- otherwise it asks for a code that is in the container's output, which only
  the person running HoppyBrew can read. A new one is made at every start.

"The home network" is a private address that came to us directly and asked for
us by a home name. Docker Desktop and some proxies hide the visitor's address
behind a private one, so the address alone is not enough: a visitor through a
proxy asks for a public name or carries a forwarding header, and so does a page
elsewhere whose own name was pointed at a home address (DNS rebinding).

As soon as there is an account the page is gone.
"""

from __future__ import annotations

import ipaddress
import secrets
import time
from typing import Optional

import jwt
from jwt.exceptions import InvalidTokenError
from sqlalchemy.orm import Session

from config import settings
from Database.Models.users import Users

#: How long after a start the home network needs no code, in seconds.
WINDOW = 60 * 60
#: Set when the first account was made here (``modules/install_state.py``).
SETUP_DONE = "setup_done_at"

ALREADY = "HoppyBrew is already set up. Sign in instead."
CODE_NEEDED = "HoppyBrew needs the code from the computer it runs on."
WRONG_CODE = "That is not the code HoppyBrew shows now. There is a new one after every start."

#: Without the characters that look alike.
_LETTERS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"
_FORWARDED = ("forwarded", "x-forwarded-for", "x-real-ip", "cf-connecting-ip", "via")
#: Written out: Python's ``is_private`` has more in it than home networks.
_HOME_NETWORKS = tuple(
    ipaddress.ip_network(network)
    for network in (
        "127.0.0.0/8", "10.0.0.0/8", "172.16.0.0/12", "192.168.0.0/16", "169.254.0.0/16",
        "::1/128", "fc00::/7", "fe80::/10",
    )
)
_HOME_NAMES = (".local", ".lan", ".home", ".home.arpa", ".internal", ".localdomain")

_code: str = ""
_since: float = 0.0


def begin() -> str:
    """Start the hour, with a new code. Returns the code."""
    global _code, _since
    _code = "-".join("".join(secrets.choice(_LETTERS) for _ in range(4)) for _ in range(3))
    _since = time.monotonic()
    return _code


def _demo_names() -> tuple:
    from seeds.demo import DEMO_USERS

    return tuple(name for name, _, _ in DEMO_USERS)


def has_accounts(db: Session) -> bool:
    """Is there an account of a person, not one of the demo data's?"""
    query = db.query(Users.id).filter(Users.username.notin_(_demo_names()))
    return query.first() is not None


def is_open(db: Session) -> bool:
    """May the first account be made in the browser?"""
    return bool(
        settings.SETUP_PAGE and settings.AUTH_ENABLED and _code and not has_accounts(db)
    )


def _home_address(value: Optional[str]) -> bool:
    try:
        ip = ipaddress.ip_address((value or "").split("%")[0])
    except ValueError:
        return False
    ip = getattr(ip, "ipv4_mapped", None) or ip
    return any(ip in network for network in _HOME_NETWORKS)


def _home_name(host: Optional[str]) -> bool:
    host = (host or "").lower().rstrip(".")
    if _home_address(host):
        return True
    if not host or ":" in host or host.replace(".", "").isdigit():
        return False
    return "." not in host or host.endswith(_HOME_NAMES)


def at_home(request) -> bool:
    if any(name in request.headers for name in _FORWARDED):
        return False
    try:
        host = request.url.hostname
    except ValueError:
        return False
    return _home_address(request.client.host if request.client else None) and _home_name(host)


def needs_code(request) -> bool:
    return time.monotonic() - _since > WINDOW or not at_home(request)


def is_code(value: Optional[str]) -> bool:
    given = "".join(c for c in (value or "").upper() if c.isalnum())
    return bool(_code) and secrets.compare_digest(given.encode(), _code.replace("-", "").encode())


#: What lets the welcome page restore a backup before there is an account: a
#: session that is nobody's, good for ``api/endpoints/backup.py``'s uploads and
#: only while the page is open.
RESTORE_PASS = {"setup": "restore"}


def is_restore_pass(token: Optional[str]) -> bool:
    if not token:
        return False
    try:
        claims = jwt.decode(token, settings.SECRET_KEY, algorithms=[settings.ALGORITHM])
    except InvalidTokenError:
        return False
    return "sub" not in claims and claims.get("setup") == RESTORE_PASS["setup"]


def banner(code: str) -> str:
    rule = "=" * 72
    return (
        f"\n{rule}\n"
        "  Welcome to HoppyBrew. Open it in your browser to choose your name and\n"
        "  password: http://localhost:3010 on this computer, unless you changed\n"
        "  the port.\n"
        f"  If it asks for a code: {code}\n"
        f"{rule}"
    )
