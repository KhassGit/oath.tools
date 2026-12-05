"""HUD summaries built from exact item and listing IDs in the current snapshot."""

from collections import defaultdict
from math import ceil, isfinite


def evidence(orders):
    prices = sorted(orders.values())
    if not prices:
        return {}
    result = {"low": prices[0], "high": prices[-1], "sellers": len(prices)}
    # A majority must agree, including at least three independently priced sellers.
    needed = max(3, ceil(len(prices) * 2 / 3))
    for i in range(len(prices) - needed + 1):
        if prices[i + needed - 1] <= prices[i] * 1.5:
            result["rate"] = prices[i]
            break
    return result


def add_order(orders, key, seller, price):
    seller = (seller or "").strip().casefold()
    if seller and price > 0 and isfinite(price):
        orders[key][seller] = min(price, orders[key].get(seller, price))


def wallet_rates(rows, book):
    """Price a wallet currency by offers that spend it, not by reversing asks."""
    exchange = defaultdict(dict)
    for base, _, _, _, prices, seller, _, count, *_ in rows:
        if base == "matpack_rivenstone" and count > 0 and len(prices) == 1:
            coin, amount = next(iter(prices.items()))
            if coin in {"gloomsilver", "gold"} and amount > 0:
                add_order(exchange, coin, seller, count / amount)

    rates = {coin: evidence(values) for coin, values in exchange.items()}
    riven = book.get("rivenstone", {})
    # Older local snapshots only stored "rate". Current books identify each side,
    # and rate may represent somebody asking for Rivenstone, not selling it.
    silver_per_riven = riven.get(
        "buy", riven.get("rate") if riven.get("source") != "sell" else None
    )
    if silver_per_riven and silver_per_riven > 0:
        rates.setdefault("gloomsilver", {}).setdefault("rate", 1 / silver_per_riven)

    gold_quote = rates.setdefault("gold", {})
    gold = book.get("gold", {})
    # A Gloomsilver pack priced in gold is in gold-to-Gloomsilver direction.
    silver_per_gold = gold.get(
        "sell", gold.get("rate") if gold.get("source") != "buy" else None
    )
    if (
        silver_per_gold
        and silver_per_gold > 0
        and silver_per_riven
        and silver_per_riven > 0
    ):
        gold_quote.setdefault("rate", silver_per_gold / silver_per_riven)
    elif riven.get("goldAsk", 0) > 0:
        gold_quote.setdefault("rate", 1 / riven["goldAsk"])
    if not gold_quote:
        del rates["gold"]
    return rates


def price_in_riven(prices, count, rates):
    if count <= 0 or not prices:
        return None
    total = 0
    for coin, amount in prices.items():
        rate = 1 if coin == "rivenstone" else rates.get(coin, {}).get("rate")
        if not rate or amount <= 0:
            return None
        total += rate * amount
    return total / count


def hud_market(rows, book, socket_runes):
    offers = []
    rates = wallet_rates(rows, book)
    packs = defaultdict(dict)
    for base, _, _, _, prices, seller, _, count, *_ in rows:
        if not base.startswith("matpack_"):
            continue
        coin = base.removeprefix("matpack_")
        if coin not in {"gloomsilver", "gold", "rivenstone"}:
            # Price materials before using them on item listings. Material quotes
            # themselves can only be anchored in Rivenstone or wallet currencies;
            # material-for-material offers cannot generate a circular rate.
            price = price_in_riven(prices, count, rates)
            if price is not None:
                add_order(packs, coin, seller, price)
    rates.update((coin, evidence(values)) for coin, values in packs.items())

    quotes = defaultdict(dict)
    for row in rows:
        base, uid, rarity, _, prices, seller, _, count = row[:8]
        if count <= 0 or not prices:
            continue
        if (
            base == "matpack_rivenstone"
            and prices.keys() == {"gloomsilver"}
            and len(row) > 9
            and row[9]
            and prices["gloomsilver"] > 0
        ):
            offers.append(
                {
                    "id": str(row[9][0]),
                    "cost": prices["gloomsilver"],
                    "count": count,
                    "seller": seller,
                }
            )
        if uid and str(rarity).lower() == "unique":
            key = uid
        elif (
            base.startswith("rune_")
            and base[5:] in socket_runes
            and str(rarity).lower() == "normal"
        ):
            key = base
        else:
            continue
        if uid and (row[11:12] and row[11] or len(row) > 12 and any(row[12].values())):
            continue
        price = price_in_riven(prices, count, rates)
        if price is not None:
            add_order(quotes, key, seller, price)
    return {
        "rivenOffers": offers,
        "lootQuotes": {
            "items": {key: evidence(values) for key, values in quotes.items()},
            "coins": rates,
        },
    }
