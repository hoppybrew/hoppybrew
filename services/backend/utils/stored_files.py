"""Where a file named in the database may be: in its own folder of the uploads.

The app writes these paths itself, but a restored backup brings rows somebody
else may have written (docs/backup.md). So a path is checked where it is used.
"""

from pathlib import Path
from typing import Optional


def stored_path(upload_dir: Path, relative_path: Optional[str], *folders: str) -> Optional[Path]:
    """``relative_path`` under ``upload_dir``; None unless it is inside one of
    ``folders`` -- so not for ``..``, an absolute path or a link that leads out."""
    if not relative_path or "\0" in relative_path:
        return None
    root = Path(upload_dir).resolve()
    path = (root / relative_path).resolve()
    if any(root / folder in path.parents for folder in folders):
        return path
    return None
