import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scanner"))
from currency_quotes import exchange_rates, silver_price
from hud_market import hud_market


class LootQuotes(unittest.TestCase):
    def test_items_priced_in_currency_do_not_create_an_exchange_quote(self):
        order = ("copper_ring", {"rivenstone": 2}, "seller-a", 1)
        usage_only = exchange_rates([order])["rivenstone"]
        self.assertEqual(usage_only["usage"], 1)
        self.assertIsNone(usage_only["rate"])
        self.assertIsNone(usage_only["buy"])
        self.assertIsNone(usage_only["sell"])
        pack = ("matpack_rivenstone", {"gloomsilver": 900}, "seller-b", 3)
        with_quote = exchange_rates([order, pack])["rivenstone"]
        self.assertEqual(with_quote["rate"], 300)
        self.assertEqual(with_quote["usage"], 1)

    def test_reference_currency_counts_items_even_without_a_currency_pack(self):
        orders = [
            ("copper_ring", {"gloomsilver": 4}, "seller-a", 1),
            ("dagger", {"gloomsilver": 8, "gold": 10}, "seller-a", 2),
            ("boots", {"rivenstone": 1}, "seller-b", 1),
        ]
        book = exchange_rates(orders)
        self.assertEqual(book["gloomsilver"], {"usage": 2})
        self.assertEqual(silver_price({"gloomsilver": 8}, 2, book), 4)
        self.assertEqual(hud_market([], book, {})["lootQuotes"]["coins"], {})
        self.assertEqual(exchange_rates([]), {})
        orders.append(("matpack_gloomsilver", {"rivenstone": 1}, "seller-b", 100))
        with_pack = exchange_rates(orders)
        self.assertEqual(with_pack["gloomsilver"], {"usage": 2, "rivenAsk": 0.01})
        self.assertEqual(with_pack["rivenstone"]["sell"], 100)

    def test_loot_uses_market_exchange_for_wallet_currencies(self):
        book = {
            "rivenstone": {"rate": 1000, "goldAsk": 300000},
            "gold": {"rate": 0.005},
        }
        coins = hud_market([], book, {})["lootQuotes"]["coins"]
        self.assertAlmostEqual(coins["gold"]["rate"] * 200000, 1)
        self.assertAlmostEqual(coins["gloomsilver"]["rate"] * 1000, 1)
        del book["gold"]
        self.assertAlmostEqual(
            hud_market([], book, {})["lootQuotes"]["coins"]["gold"]["rate"] * 300000, 1
        )
        self.assertEqual(hud_market([], {}, {})["lootQuotes"]["coins"], {})

    def test_sellers_and_price_spread(self):
        def row(seller, price):
            return [
                "amulet",
                "chase",
                "Unique",
                {},
                {"rivenstone": price},
                seller,
                84,
                1,
            ]

        rows = [row("A", 18), row("a", 30), row("B", 90)]

        def quote():
            return hud_market(rows, {}, {})["lootQuotes"]["items"]["chase"]

        self.assertEqual(quote(), {"low": 18, "high": 90, "sellers": 2})
        rows.extend([row("C", 19), row("D", 20)])
        self.assertEqual(quote()["rate"], 18)

    def test_only_socket_runes_receive_normal_rune_quotes(self):
        rows = [
            [base, "", "Normal", {}, {"rivenstone": 2}, "seller", 84, 1]
            for base in ("rune_othala", "rune_ring", "rune_dagger_1")
        ]
        items = hud_market(rows, {}, {"othala"})["lootQuotes"]["items"]
        self.assertEqual(items, {"rune_othala": {"low": 2, "high": 2, "sellers": 1}})


class EconomyQuoteDirections(unittest.TestCase):
    @staticmethod
    def pack(currency, price, seller, count=1):
        return ["matpack_" + currency, "", "Normal", {}, price, seller, 84, count]

    @staticmethod
    def item(price, seller):
        return ["amulet", "chase", "Unique", {}, price, seller, 84, 1]

    def snapshot(self, rows):
        book = exchange_rates((r[0], r[4], r[5], r[7]) for r in rows)
        return hud_market(rows, book, {})["lootQuotes"]

    def test_reverse_only_public_shape_does_not_value_silver_pickups(self):
        rows = [
            self.pack("gloomsilver", {"rivenstone": 1}, "one seller", 50)
            for _ in range(3)
        ]
        rows += [self.item({"gloomsilver": 100}, seller) for seller in ("A", "B", "C")]
        out = self.snapshot(rows)
        self.assertNotIn("gloomsilver", out["coins"])
        self.assertNotIn("chase", out["items"])

    def test_opposite_directions_are_not_sampled_together(self):
        out = self.snapshot(
            [
                self.pack("rivenstone", {"gloomsilver": 100}, "direct"),
                self.pack("gloomsilver", {"rivenstone": 1}, "reverse B", 100),
                self.pack("gloomsilver", {"rivenstone": 1}, "reverse C", 100),
            ]
        )
        self.assertEqual(
            out["coins"]["gloomsilver"],
            {"low": 0.01, "high": 0.01, "sellers": 1, "rate": 0.01},
        )

    def test_cross_rate_uses_a_listing_that_spends_gold(self):
        direct = self.pack("rivenstone", {"gloomsilver": 100}, "R")
        paid_in_silver = self.pack("gold", {"gloomsilver": 20}, "A", 1000)
        gold_for_silver = self.pack("gloomsilver", {"gold": 10}, "B")
        self.assertNotIn("gold", self.snapshot([direct, paid_in_silver])["coins"])
        self.assertAlmostEqual(
            self.snapshot([direct, paid_in_silver, gold_for_silver])["coins"]["gold"][
                "rate"
            ],
            0.001,
        )

    def test_material_anchors_price_items_not_circular_materials(self):
        mats = [
            self.pack("ember", {"rivenstone": 2}, seller, 10)
            for seller in ("mat A", "mat B", "mat C")
        ]
        items = [self.item({"ember": 20}, seller) for seller in ("A", "B", "C")]
        barter = [
            self.pack("oathsteel", {"ember": 1}, seller)
            for seller in ("trade A", "trade B", "trade C")
        ]
        for rows in (items + barter + mats, list(reversed(items + barter + mats))):
            out = self.snapshot(rows)
            self.assertEqual(out["coins"]["ember"]["rate"], 0.2)
            self.assertEqual(out["items"]["chase"]["rate"], 4)
            self.assertNotIn("oathsteel", out["coins"])
        self.assertNotIn("chase", self.snapshot(items + mats[:2])["items"])
