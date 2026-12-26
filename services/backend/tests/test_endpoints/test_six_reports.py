"""The faults reported in #148, #150, #151, #153, #165 and #167."""

import io
import re
from types import SimpleNamespace

import pytest

import Database.Models as models
from Database.Models.Ingredients.ingredient_library import LibraryHop
from Database.Models.Suppliers.supplier import ScrapingSupplier, SupplierProduct
from modules.beerxml_exporter import _misc_amount
from modules.recipe_service import beerxml_misc_amount, beerxml_weighed_to_grams

RECIPE = """<?xml version="1.0" encoding="utf-8"?>
<RECIPES><RECIPE>
 <NAME>Weighed</NAME><VERSION>1</VERSION><TYPE>All Grain</TYPE><BREWER>Tester</BREWER>
 <BATCH_SIZE>20.0</BATCH_SIZE><BOIL_SIZE>25.0</BOIL_SIZE><BOIL_TIME>60</BOIL_TIME>
 <EFFICIENCY>75.0</EFFICIENCY>
 <YEASTS>
  <YEAST><NAME>Dry</NAME><VERSION>1</VERSION><TYPE>Ale</TYPE><FORM>Dry</FORM>
   <AMOUNT>0.0115</AMOUNT><AMOUNT_IS_WEIGHT>TRUE</AMOUNT_IS_WEIGHT></YEAST>
  <YEAST><NAME>Liquid</NAME><VERSION>1</VERSION><TYPE>Ale</TYPE><FORM>Liquid</FORM>
   <AMOUNT>0.125</AMOUNT><AMOUNT_IS_WEIGHT>FALSE</AMOUNT_IS_WEIGHT></YEAST>
 </YEASTS>
 <MISCS>
  <MISC><NAME>Gypsum</NAME><VERSION>1</VERSION><TYPE>Water Agent</TYPE><USE>Mash</USE>
   <TIME>60</TIME><AMOUNT>0.005</AMOUNT><AMOUNT_IS_WEIGHT>TRUE</AMOUNT_IS_WEIGHT></MISC>
  <MISC><NAME>Lactic acid</NAME><VERSION>1</VERSION><TYPE>Water Agent</TYPE><USE>Mash</USE>
   <TIME>60</TIME><AMOUNT>0.004</AMOUNT></MISC>
 </MISCS>
</RECIPE></RECIPES>
"""


def _import(client, xml):
    resp = client.post(
        "/recipes/import/beerxml",
        files={"file": ("r.xml", io.BytesIO(xml.encode()), "application/xml")},
    )
    assert resp.status_code == 200, resp.text
    recipe_id = resp.json()["recipe_ids"][0]
    recipe = client.get(f"/recipes/{recipe_id}").json()
    return recipe_id, {
        row["name"]: float(row["amount"]) for row in recipe["yeasts"] + recipe["miscs"]
    }


def test_beerxml_weights_are_kilograms_outside_and_grams_inside(client):
    recipe_id, amounts = _import(client, RECIPE)
    assert amounts == pytest.approx(
        {"Dry": 11.5, "Liquid": 0.125, "Gypsum": 5.0, "Lactic acid": 4.0}
    )

    xml = client.get(f"/recipes/{recipe_id}/export/beerxml").text
    written = [float(a) for a in re.findall(r"<AMOUNT>([^<]+)</AMOUNT>", xml)]
    assert sorted(written) == pytest.approx([0.004, 0.005, 0.0115, 0.125])

    # Out and in again changes nothing.
    assert _import(client, xml.replace("Weighed", "Again"))[1] == pytest.approx(amounts)


@pytest.mark.parametrize(
    "amount, weighed, shown, limit, grams",
    [
        (0.0115, True, "11.5 g", 1, 11.5),
        (11.5, True, None, 1, 11.5),  # yeast from HoppyBrew 2.17.0 or older
        (5.0, True, "5 g", None, 5.0),  # and a misc, known by its display text
        (2.0, True, "2 kg", None, 2000.0),  # two kilograms of raspberries
        (2.0, True, None, None, 2000.0),
        (0.0, True, "0 g", None, 0.0),
        (1.0, False, "1 pkg", 1, 1.0),
        (1.0, None, None, 1, 1.0),
        (None, True, None, 1, None),
    ],
)
def test_which_unit_a_weighed_row_is_in(amount, weighed, shown, limit, grams):
    row = SimpleNamespace(amount=amount, amount_is_weight=weighed, display_amount=shown)
    assert beerxml_weighed_to_grams(row, already_grams_from=limit) == (
        None if grams is None else pytest.approx(grams)
    )


@pytest.mark.parametrize(
    "amount, shown, kind, kept, written",
    [
        (0.5, None, "Other", 500.0, 0.5),
        (0.5, "0.5 l", "Other", 500.0, 0.5),
        (0.004, "4.00 ml", "Water Agent", 4.0, 0.004),
        (0.00493, "1.00 tsp", "Spice", 4.93, 0.00493),
        (2.0, None, "Flavor", 2000.0, 2.0),
        (1.0, "1 items", "Fining", 1.0, 1.0),  # a count, not a litre
        (500.0, "500 ml", "Other", 500.0, 0.5),  # from HoppyBrew 2.17.0 or older
        (4.0, None, "Water Agent", 4.0, 0.004),  # the same, without the text
        (0.0, None, "Other", 0.0, 0.0),
        (None, None, "Other", None, None),
    ],
)
@pytest.mark.parametrize("weighed", [False, None])
def test_a_misc_that_is_not_weighed_is_litres_outside(
    amount, shown, kind, kept, written, weighed
):
    row = SimpleNamespace(
        amount=amount, amount_is_weight=weighed, display_amount=shown, type=kind
    )
    here = beerxml_misc_amount(row)
    assert here == (None if kept is None else pytest.approx(kept))
    row.amount = here
    assert _misc_amount(row) == (None if written is None else pytest.approx(written))


def test_beerxml_keeps_the_temperature_of_all_three_stages(client):
    stages = "".join(
        f"<{stage}_AGE>{days}</{stage}_AGE><{stage}_TEMP>{temp}</{stage}_TEMP>"
        for stage, days, temp in (
            ("PRIMARY", 7, 19.0), ("SECONDARY", 14, 15.5), ("TERTIARY", 21, 12.0)
        )
    )
    recipe_id, _ = _import(client, RECIPE.replace("<YEASTS>", stages + "<YEASTS>", 1))
    recipe = client.get(f"/recipes/{recipe_id}").json()
    assert [recipe[f"{s}_temp"] for s in ("primary", "secondary", "tertiary")] == [19.0, 15.5, 12.0]
    xml = client.get(f"/recipes/{recipe_id}/export/beerxml").text
    assert re.findall(r"<\w+ARY_TEMP>([^<]+)<", xml) == ["19.0", "15.5", "12.0"]


@pytest.mark.parametrize("path", ["/inventory/items", "/inventory/transactions"])
@pytest.mark.parametrize("query", ["limit=-1", "limit=0", "limit=501", "offset=-5"])
def test_a_page_out_of_range_is_refused(client, path, query):
    assert client.get(f"{path}?{query}").status_code == 422
    assert client.get(f"{path}?limit=1&offset=0").status_code == 200


@pytest.mark.parametrize(
    "kind, model",
    [
        ("hops", models.RecipeHop),
        ("miscs", models.RecipeMisc),
        ("yeasts", models.RecipeYeast),
        ("fermentables", models.RecipeFermentable),
    ],
)
def test_the_ingredient_lists_of_all_recipes_answer(client, db_session, kind, model):
    recipe = models.Recipes(name="Listed")
    db_session.add(recipe)
    db_session.flush()
    db_session.add(model(recipe_id=recipe.id, name="In a recipe"))
    db_session.commit()

    resp = client.get(f"/recipes/{kind}")
    assert resp.status_code == 200, resp.text
    assert [row["name"] for row in resp.json()] == ["In a recipe"]
    assert client.get(f"/recipes/{recipe.id}").json()["name"] == "Listed"


def test_both_ways_of_linking_a_product_agree(client, db_session):
    shop = ScrapingSupplier(
        name="Hop Shop", website_url="https://shop.example", country_code="SK", currency="EUR"
    )
    hop = LibraryHop(name="Cascade")
    db_session.add_all([shop, hop])
    db_session.flush()
    product = SupplierProduct(
        supplier_id=shop.id,
        product_url="https://shop.example/cascade",
        name="Cascade",
        category="hops",
    )
    db_session.add(product)
    db_session.commit()

    here = f"/suppliers/{shop.id}/products/{product.id}/link"
    there = f"/supplier-products/{product.id}/link"
    links = [
        lambda: client.post(f"{here}?match_type=hop&match_id={hop.id}"),
        lambda: client.post(there, json={"library_hop_id": hop.id}),
    ]

    def state():
        db_session.expire_all()
        unmatched = client.get(f"/suppliers/{shop.id}/products/unmatched").json()
        return db_session.get(SupplierProduct, product.id).match_status, len(unmatched)

    assert state() == ("pending", 1)
    for link in links:
        for unlink in (here, there):
            assert link().status_code == 200
            assert state() == ("matched", 0)
            assert client.post(f"/suppliers/{shop.id}/match-all").json()["total"] == 0
            assert client.delete(unlink).status_code == 200
            assert state() == ("pending", 1)
