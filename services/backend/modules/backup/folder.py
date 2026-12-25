"""The working folder, ``<UPLOAD_DIR>/.backup``, and swapping the uploads.

Beside the uploads, so that moving them is a rename on one disk: instant, and
the old files are still there to go back to.

    incoming/<id>.zip   a file being uploaded, then checked
    ready/<id>.zip      a backup waiting to be downloaded
    staging/            the files of the backup being restored
    next/               the data being replaced, until the restore is done
    previous/           what the last restore replaced, for "Undo"
"""

from __future__ import annotations

import json
import shutil
import time
import zipfile
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import List, Optional

from config import settings
from logger_config import get_logger
from modules.backup.archive import PRODUCT_PICTURES, Contents

logger = get_logger(__name__)

UNDO_DAYS = 7
#: How long a file is kept: one being sent, on a slow connection, and one to download.
STALE_SECONDS = {"incoming": 24 * 3600, "ready": 3600}


def uploads() -> Path:
    return Path(settings.UPLOAD_DIR).resolve()


def work(*parts: str) -> Path:
    return uploads().joinpath(".backup", *parts)


def free() -> int:
    return shutil.disk_usage(uploads()).free


def make(*parts: str) -> Path:
    path = work(*parts)
    path.mkdir(parents=True, exist_ok=True, mode=0o700)
    return path


def remove(path: Path) -> None:
    if path.is_dir() and not path.is_symlink():
        shutil.rmtree(path, ignore_errors=True)
    else:
        path.unlink(missing_ok=True)


def tidy() -> None:
    """Remove what nobody came back for."""
    for name, seconds in STALE_SECONDS.items():
        folder = work(name)
        for path in folder.iterdir() if folder.is_dir() else ():
            try:
                if time.time() - path.stat().st_mtime > seconds:
                    remove(path)
            except FileNotFoundError:
                continue
    state = read_state("previous")
    if state and datetime.fromisoformat(state["until"]) < datetime.now(timezone.utc):
        remove(work("previous"))


# -- What the last restore replaced -------------------------------------------


def write_state(
    folder: str, marker: str, backup_from: str, *, product_pictures: bool, undone: bool
) -> None:
    until = datetime.now(timezone.utc) + timedelta(days=UNDO_DAYS)
    work(folder, "state.json").write_text(
        json.dumps({
            "marker": marker,
            "backup_from": backup_from,
            "product_pictures": product_pictures,
            "undone": undone,
            "until": until.isoformat(timespec="seconds"),
        })
    )


def read_state(folder: str) -> Optional[dict]:
    try:
        state = json.loads(work(folder, "state.json").read_text())
        datetime.fromisoformat(state["until"])
        state["product_pictures"]
        return state
    except (OSError, ValueError, KeyError, TypeError):
        return None


# -- The files ----------------------------------------------------------------


def unpack(contents: Contents) -> Path:
    """The backup's files, in ``staging``."""
    remove(work("staging"))
    staging = make("staging")
    with zipfile.ZipFile(contents.path) as archive:
        for member, place in contents.files:
            target = staging / place
            target.parent.mkdir(parents=True, exist_ok=True)
            with archive.open(member) as source, open(target, "xb") as out:
                shutil.copyfileobj(source, out, 1024 * 1024)
    return staging


def _names(folder: Path) -> List[str]:
    if not folder.is_dir():
        return []
    return sorted(p.name for p in folder.iterdir() if not p.name.startswith("."))


def swap(incoming: Path, *, product_pictures: bool) -> None:
    """Move the uploads to ``next/files`` and ``incoming``'s into their place.

    Without ``product_pictures`` the shop's pictures stay where they are: the
    backup has none, and the ones here still fit the same products. What will
    be moved is written down first, so ``swap_back`` can undo half a swap.
    """
    root, outgoing = uploads(), make("next", "files")
    stays = set() if product_pictures else {PRODUCT_PICTURES}
    out = [name for name in _names(root) if name not in stays]
    into = [name for name in _names(incoming) if name not in stays]
    work("next", "plan.json").write_text(
        json.dumps({"incoming": incoming.relative_to(work()).as_posix(), "out": out, "in": into})
    )
    for name in out:
        (root / name).rename(outgoing / name)
    for name in into:
        (incoming / name).rename(root / name)


def swap_back() -> None:
    """Undo a ``swap``, also one that stopped halfway."""
    try:
        plan = json.loads(work("next", "plan.json").read_text())
    except (OSError, ValueError):
        return  # Nothing was moved yet.
    root, incoming, outgoing = uploads(), work(plan["incoming"]), work("next", "files")
    for name in plan["in"]:
        if not (incoming / name).exists() and (root / name).exists():
            (root / name).rename(incoming / name)
    for name in plan["out"]:
        if (outgoing / name).exists():
            (outgoing / name).rename(root / name)
    work("next", "plan.json").unlink()


def finish(*, undone: bool) -> None:
    """The restore is saved: keep what it replaced, or after an undo nothing."""
    remove(work("previous"))
    if undone:
        remove(work("next"))
    else:
        work("next").rename(work("previous"))
    remove(work("staging"))


def give_up() -> None:
    """The restore was not saved: everything back where it was."""
    swap_back()
    remove(work("next"))
    remove(work("staging"))
