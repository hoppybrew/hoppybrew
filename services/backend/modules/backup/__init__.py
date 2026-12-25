"""Backup and restore from Settings (docs/backup.md).

``archive``  the file: what is in it, writing one, looking into one.
``restore``  replacing the install's data with a file's, all or nothing.
``folder``   the working folder beside the uploads, and swapping the uploads.
``guard``    one job at a time, and no other request while data is replaced.
"""


class BackupError(Exception):
    """Something the administrator has to know, in words for them."""

    def __init__(self, detail: str, status: int = 422):
        super().__init__(detail)
        self.detail = detail
        self.status = status


DAMAGED = "This file is damaged or incomplete. Nothing was changed."
NOT_A_BACKUP = "This is not a HoppyBrew backup. Nothing was changed."
NO_ADMIN = "This backup has no administrator who could sign in. Nothing was changed."
NO_SPACE = "There is not enough free space on the server."
BUSY = "A backup or a restore is already running. Try again in a moment."
IN_USE = "HoppyBrew is busy right now. Nothing was changed. Try again in a moment."
FAILED = "The backup could not be restored. Nothing was changed."
NOT_SUPPORTED = "Backups from Settings need PostgreSQL."
UPLOAD_GONE = "The uploaded file is gone. Choose it again."
NOTHING_TO_UNDO = "There is no restore to undo."


def newer(version: str) -> BackupError:
    return BackupError(
        f"This backup comes from a newer HoppyBrew ({version}). Nothing was changed. "
        "Update HoppyBrew first, then restore it."
    )


def too_big(limit: int) -> BackupError:
    return BackupError(
        f"The file is too large. The maximum size is {limit / 1024**3:g} GB.", 413
    )
