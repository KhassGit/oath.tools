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
