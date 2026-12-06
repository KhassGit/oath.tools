"""Strict, local-only item identity for diagnosing failed clipboard scans."""

import io
import re
from collections import defaultdict

from comparison_cards import coordinate, hovered_item_lines

RARITIES = {"normal", "magic", "rare", "unique"}


def normalized(text):
    return " ".join(re.findall(r"[a-z0-9]+", text.casefold()))


def tooltip_identity(lines, bases, uniques):
    base_ids = defaultdict(set)
    unique_ids = defaultdict(set)
    for base, name in bases.items():
        base_ids[normalized(name)].add(base)
    for uid, (name, base, *_) in uniques.items():
        unique_ids[(base, normalized(name))].add(uid)

    rows = sorted(hovered_item_lines(lines), key=lambda row: coordinate(row, "y"))
    matches = set()
    for header in rows:
        words = normalized(header["text"]).split()
        if len(words) < 2:
            continue
        rarity, label = (
            (words[0], " ".join(words[1:]))
            if words[0] in RARITIES
            else (words[-1], " ".join(words[:-1]))
        )
        if rarity not in RARITIES or len(base_ids[label]) != 1:
            continue
        base = next(iter(base_ids[label]))
        x, y = coordinate(header, "x"), coordinate(header, "y")
        title_rows = [
            row["text"]
            for row in rows
            if abs(coordinate(row, "x") - x) <= 24
            and 4 <= y - coordinate(row, "y") <= 64
        ]
        if not title_rows:
            continue
        uid, variant = "", ""
        if rarity == "unique":
            titles = set()
            for count in (1, 2):
                title = normalized(" ".join(title_rows[-count:]))
                forged = title.startswith("emberforged ")
                title = title.removeprefix("emberforged ")
                for candidate in unique_ids[(base, title)]:
                    titles.add((candidate, "Emberforged " if forged else ""))
            if len(titles) != 1:
                continue
            uid, variant = titles.pop()
            emberforged_line = any(
                normalized(row["text"]).startswith("emberforged ")
                and 0 < coordinate(row, "y") - y < 112
                and abs(coordinate(row, "x") - x) <= 24
                for row in rows
            )
            if bool(variant) != emberforged_line:
                continue
        else:
            title = title_rows[-1]
            if not re.fullmatch(r"[A-Za-z][A-Za-z' -]{3,80}", title.strip()):
                continue
        matches.add((base, uid, rarity.title(), variant))
    if len(matches) != 1:
        return {}
    base, uid, rarity, prefix = matches.pop()
    return {
        "base": base,
        "uid": uid,
        "rarity": rarity,
        "title": prefix + (uniques[uid][0] if uid else ""),
        "source": "ocr",
    }


def clipboard_result_with_report_image(text, parse, snapshot, detail):
    """Only snapshot eligible failures, before an overlay could cover the tooltip."""
    parsed = parse(text)
    if parsed or detail in {"foreground-lost", "clipboard-owner-mismatch"}:
        return parsed, None
    return parsed, snapshot()


def report_image_identity(image, recognize, bases, uniques):
    """Recognize only item identity from an in-memory tooltip image."""
    with io.BytesIO() as png:
        image.save(png, format="PNG")
        return tooltip_identity(recognize(png=png.getvalue()), bases, uniques)
