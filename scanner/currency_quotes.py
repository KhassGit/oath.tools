"""Gloomsilver equivalents derived from posted currency pack orders."""

from collections import defaultdict


def exchange_rates(orders):
    sides = defaultdict(lambda: {"buy": [], "sell": []})
    gold_asks = {}
    riven_asks = {}
    usage = defaultdict(int)
    for base, prices, seller, count in orders:
        for coin in prices:
            usage[coin] += 1
        if not base.startswith("matpack_") or count <= 0 or len(prices) != 1:
            continue
        resource = base.removeprefix("matpack_")
        coin, amount = next(iter(prices.items()))
        if amount <= 0 or resource == coin:
            continue
        if coin == "rivenstone":
            unit = amount / count
            riven_asks[resource] = min(unit, riven_asks.get(resource, unit))
        if coin == "gold":
            unit = amount / count
            gold_asks[resource] = min(unit, gold_asks.get(resource, unit))
        if coin == "gloomsilver":
            sides[resource]["buy"].append((amount / count, seller))
        elif resource == "gloomsilver":
            sides[coin]["sell"].append((count / amount, seller))

    result = {}
    # Gloomsilver is the reference unit. Report its use without inventing a quote.
    if usage.get("gloomsilver"):
        result["gloomsilver"] = {"usage": usage["gloomsilver"]}
    for coin in (usage.keys() | sides.keys()) - {"gloomsilver"}:
        data = {"usage": usage[coin]}
        for side, best in (("buy", min), ("sell", max)):
            offers = sides[coin][side]
            data[side] = best((price for price, _ in offers), default=None)
            data[side + "N"] = len(offers)
            data[side + "Sellers"] = len({seller for _, seller in offers})
        source = "buy" if data["buy"] is not None else "sell"
        data.update(rate=data[source], source=source if data[source] else None)
        result[coin] = data
    for coin, price in gold_asks.items():
        result.setdefault(coin, {"usage": usage[coin]})["goldAsk"] = price
    for coin, price in riven_asks.items():
        result.setdefault(coin, {"usage": usage[coin]})["rivenAsk"] = price
    return result


def silver_price(prices, count, book):
    if not prices or count <= 0:
        return None
    total = 0
    for coin, amount in prices.items():
        rate = 1 if coin == "gloomsilver" else book.get(coin, {}).get("rate")
        if not rate:
            return None
        total += amount * rate
    return total / count
