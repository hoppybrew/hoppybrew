# Backup and restore

**Settings → Backup** puts everything in HoppyBrew into one file, and brings it
back from one: on the same install, or on another computer. Only an administrator
sees it.

## Make a backup

Press **Download backup** and keep the file somewhere other than the server. Keep
it private too: it holds all your data and everybody's account.

**In the file**: recipes, batches, readings, stock, orders, tastings, settings,
accounts, and every uploaded picture and attachment. The pictures of shop products
are often the largest part. Without them the file is much smaller, and they can be
fetched from the shops again.

**Not in the file**: the keys and addresses that open an account somewhere else.
These are the keys for the AI chat and YouTube, the token for notifications, a
device's Brewfather address and the request headers of a shop. Your `.env` file is
not in it either. Notes and logs are copied as they are, so a password you once
wrote in a note is in the file.

Nothing is backed up by itself. For a backup every night, see the
[backup guide](../documents/BACKUP_RESTORE_GUIDE.md).

## Restore a backup

1. Press **Choose a backup file…**. HoppyBrew checks the whole file first.
2. Compare what is in the backup with what you have now.
3. Tick the box and press **Restore backup**.

**It replaces everything**, it does not add to what is there. Accounts and
passwords are the ones from the backup too. If your account is not an
administrator in it, the window says so beforehand, with the name to sign in with.

- **On a new computer** choose **Restore a backup** on the welcome page, before you
  make an account ([Install HoppyBrew](install.md)).
- **Only restore a file you trust.** Whoever made it decides who can sign in
  afterwards.
- **The keys** you have now stay, where they still belong to the same service.
  On a new install you enter them again.
- **The pictures of shop products** you have now stay when the backup has none.
- **A backup from an older HoppyBrew** is brought up to date. One from a newer
  version is refused: update HoppyBrew first.
- **While it runs**, usually for less than a minute, HoppyBrew answers nothing
  else.

If anything goes wrong, nothing is changed. That also goes for a server that stops
halfway: HoppyBrew puts things right at the next start.

## Undo a restore

HoppyBrew keeps a copy of what you had for 7 days. **Undo the restore** goes back
to it. What was added after the restore goes away then.

## Move to another computer

1. Press **Download backup** on the old one.
2. [Install HoppyBrew](install.md) on the new one, and open it.
3. Choose **Restore a backup** on the welcome page. (An install that is set up with a
   `.env` file has none: sign in and restore in **Settings → Backup**.) Then sign in
   with your old name and password.
4. Enter the keys again, if you use the AI chat, notifications or YouTube.

## For whoever runs the server

- **PostgreSQL only.** An install on SQLite has one database file: copy that and
  the uploads folder.
- **Room.** Restoring needs free space for the file, for its contents, and for the
  copy that can be undone. It is refused when there is not enough.
- **Size.** Up to 5 GB, `MAX_BACKUP_SIZE` in bytes. A file is sent in pieces of
  4 MB, so a proxy that lets ordinary pictures through also lets a backup through.
- **Other database users.** A restore makes the tables anew. Rights you gave to
  another database user, such as one for reports, have to be given again.
- **Not a replacement for a dump before an upgrade.** To go back to an older
  version, follow [Upgrade and roll back](../documents/guides/UPGRADE_AND_ROLLBACK.md).
- **The file** is a zip: `manifest.json`, one CSV file for each table under
  `data/`, and the uploads under `files/`. It holds rows and never SQL, so nothing
  in a file is ever run.
