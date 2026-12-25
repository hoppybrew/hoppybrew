"""Where a file named in the database may be: in its own folder of the uploads.

The app writes these paths itself, but a restored backup brings rows somebody
else may have written (docs/backup.md). So a path is checked where it is used.
"""

import os
from pathlib import Path
from typing import Optional


def stored_path(upload_dir: Path, relative_path: Optional[str], *folders: str) -> Optional[Path]:
    """``relative_path`` under ``upload_dir``; None unless it is inside one of
    ``folders`` -- so not for ``..``, an absolute path or a link that leads out."""
    if not relative_path or "\0" in relative_path:
        return None
    root = os.path.realpath(upload_dir)
    path = os.path.normpath(os.path.join(root, relative_path))
    for folder in folders:
        inside = os.path.join(root, folder) + os.sep
        if path.startswith(inside):
            # Once more with links followed.
            found = Path(path).resolve()
            return found if str(found).startswith(inside) else None
    return None
