"""A path in the database never leads out of the attachments' own folder.

The app writes these paths itself, but a restored backup may hold rows that
somebody made by hand: a path to the server's own files, or to the copy a
restore keeps for the undo, which has the keys in it.
"""

import pytest

import Database.Models as models
from api.endpoints import order_attachments, recipe_attachments
from modules.order_rename_service import AttachmentPathOutside, rename_order
from utils.stored_files import stored_path

OUTSIDE = [
    "../secret.txt",
    "orders/../../secret.txt",
    "orders/../.backup/previous/database.zip",
    ".backup/previous/database.zip",
    "journal/1/a.jpg",
    "orders/link.txt",
    "orders",
    "",
]


@pytest.fixture
def root(tmp_path, monkeypatch):
    root = tmp_path / "uploads"
    for name in ("orders/PO-1/bill.txt", ".backup/previous/database.zip", "journal/1/a.jpg"):
        (root / name).parent.mkdir(parents=True, exist_ok=True)
        (root / name).write_text("kept")
    (tmp_path / "secret.txt").write_text("kept")
    (root / "orders/link.txt").symlink_to(tmp_path / "secret.txt")
    for module in (order_attachments, recipe_attachments):
        monkeypatch.setattr(module, "UPLOAD_DIR", root)
    return root


def everything(root):
    return {p: p.read_text() for p in root.parent.rglob("*") if p.is_file()}


def test_a_path_inside_is_found(root):
    assert stored_path(root, "orders/PO-1/bill.txt", "orders").read_text() == "kept"


@pytest.mark.parametrize("path", OUTSIDE)
def test_an_order_attachment_outside_is_neither_sent_nor_deleted(client, db_session, root, path):
    before = everything(root)
    for made_up in (path, str(root.parent / "secret.txt")):
        row = models.OrderAttachment(
            order_reference="PO-1", filename="bill.txt", stored_filename="x.txt",
            file_path=made_up, file_size=4, mime_type="text/plain",
        )
        db_session.add(row)
        db_session.commit()
        url = f"/inventory/orders/PO-1/attachments/{row.id}"
        assert client.get(f"{url}/download").status_code == 404
        assert client.delete(url).status_code == 204
    assert everything(root) == before


@pytest.mark.parametrize("path", OUTSIDE)
def test_a_recipe_attachment_outside_is_neither_sent_nor_deleted(client, db_session, root, path):
    before = everything(root)
    recipe = models.Recipes(name="Pale", is_batch=False)
    db_session.add(recipe)
    db_session.flush()
    row = models.RecipeAttachment(
        recipe_id=recipe.id, filename="a.txt", stored_filename="x.txt",
        file_path=path, file_size=4, mime_type="text/plain",
    )
    db_session.add(row)
    db_session.commit()
    url = f"/recipes/{recipe.id}/attachments/{row.id}"
    assert client.get(f"{url}/download").status_code == 404
    assert client.delete(url).status_code == 204
    assert everything(root) == before


def test_renaming_an_order_does_not_fetch_a_file_from_outside(db_session, root):
    db_session.add(models.WantedItem(custom_name="Malt", quantity=1, order_reference="PO-1"))
    db_session.add(models.OrderAttachment(
        order_reference="PO-1", filename="bill.zip", stored_filename="x.zip",
        file_path=".backup/previous/database.zip", file_size=4, mime_type="application/zip",
    ))
    db_session.commit()
    before = everything(root)
    with pytest.raises(AttachmentPathOutside):
        rename_order(
            db_session, reference="PO-1", supplier_id=None, new_reference="PO-2", upload_dir=root
        )
    assert everything(root) == before
