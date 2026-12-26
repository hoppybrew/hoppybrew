"""The shopping list adds up in EUR, whatever currency a shop charges in (#198).

A product for 849 CZK was put on the list at 849 with no currency, and the
list prints euros.
"""

from decimal import Decimal

import pytest

from Database.Models.stock_ledger import WantedItem
from Database.Models.Suppliers.supplier import ScrapingSupplier, SupplierProduct
from Services import currency_service
from Services.currency_service import CurrencyService


@pytest.fixture(autouse=True)
def rates(monkeypatch):
    """25 CZK to the euro, and nobody asks the ECB."""
    service = CurrencyService()
    monkeypatch.setattr(service, "_fetch_ecb_rate", lambda currency: None)
    service.update_default_rates({"CZK": 0.04})
    monkeypatch.setattr(currency_service, "_currency_service", service)


def _product(db, currency="CZK", price="849.00"):
    supplier = ScrapingSupplier(
        name="Test Shop", website_url="https://shop.example", country_code="CZ", currency="CZK"
    )
    db.add(supplier)
    db.commit()
    product = SupplierProduct(
        supplier_id=supplier.id,
        product_url="https://shop.example/refractometer",
        name="Refractometer",
        category="equipment",
        price=Decimal(price) if price else None,
        currency=currency,
    )
    db.add(product)
    db.commit()
    return product


def test_a_product_added_from_the_catalogue_is_estimated_in_euros(client, db_session):
    product = _product(db_session)
    row = client.post(f"/inventory/wanted/from-product/{product.id}?quantity=2").json()
    assert float(row["estimated_cost"]) == pytest.approx(67.92)
    # The shop's own price stays beside it.
    assert row["linked_product"]["price"] == 849
    assert row["linked_product"]["currency"] == "CZK"
    assert row["linked_product"]["price_eur"] == pytest.approx(33.96)


def test_the_estimate_worked_out_for_the_list_is_in_euros(client, db_session):
    product = _product(db_session)
    row = client.post("/inventory/wanted", json={"product_id": product.id, "unit": "pkg"}).json()
    assert db_session.query(WantedItem).one().estimated_cost is None
    assert float(row["estimated_cost"]) == pytest.approx(33.96)
    # And again when the amount changes.
    changed = client.put(f"/inventory/wanted/{row['id']}", json={"quantity": 3}).json()
    assert float(changed["estimated_cost"]) == pytest.approx(101.88)


def test_an_estimate_in_another_currency_is_stored_in_euros(client, db_session):
    body = {"custom_name": "Malt", "estimated_cost": 100, "estimated_currency": "CZK"}
    row = client.post("/inventory/wanted", json=body).json()
    assert float(row["estimated_cost"]) == pytest.approx(4)
    # EUR, or nothing said, is stored as it is.
    for currency in ("EUR", None):
        row = client.post("/inventory/wanted", json={**body, "estimated_currency": currency}).json()
        assert float(row["estimated_cost"]) == pytest.approx(100)


def test_a_currency_without_a_rate_has_no_estimate(client, db_session):
    product = _product(db_session, currency="XYZ")
    row = client.post(f"/inventory/wanted/from-product/{product.id}").json()
    assert row["estimated_cost"] is None
    assert row["linked_product"]["price_eur"] is None
    body = {"custom_name": "Malt", "estimated_cost": 100, "estimated_currency": "XYZ"}
    assert client.post("/inventory/wanted", json=body).json()["estimated_cost"] is None


def test_a_product_without_a_price_has_no_estimate(client, db_session):
    product = _product(db_session, price=None)
    assert client.post(f"/inventory/wanted/from-product/{product.id}").json()["estimated_cost"] is None
