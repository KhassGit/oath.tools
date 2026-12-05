"""Verify numbered affix rows against a second, enlarged reading of the tooltip."""

import re
from pathlib import Path
from tempfile import TemporaryDirectory

from PIL import Image


def verify_badges(
    image,
    left,
    stop,
    marks,
    body,
    read,
    parse,
    pos,
    valid,
    *,
    grown_candidate=None,
    exact_grown=None,
    exact_t0_marks=(),
):
    badges = []
    for y, tier in sorted(set(marks)):
        if badges and abs(y - badges[-1][0]) <= 6:
            continue
        badges.append((y, tier))
    if not badges:
        return [], []
    # OCR one sheet for all rows, with whitespace separating different affixes.
    tiles = []
    first_x = max(0, int(left) - 2)
    for i, (y, tier) in enumerate(badges):
        bottom = badges[i + 1][0] - 4 if i + 1 < len(badges) else stop
        top = max(0, int(y) - 5)
        height = max(1, min(int(bottom) - top, 90, image.height - top))
        tile = image.crop((first_x, top, min(image.width, first_x + 395), top + height))
        tiles.append(
            tile.resize((tile.width * 3, tile.height * 3))
            .getchannel("R")
            .point(lambda v: 255 if v > 155 else 0)
        )
    offsets = []
    sheet = Image.new(
        "L", (max(t.width for t in tiles), sum(t.height + 38 for t in tiles)), 0
    )
    offset = 0
    for tile in tiles:
        sheet.paste(tile, (0, offset))
        offsets.append(offset)
        offset += tile.height + 38
    with TemporaryDirectory() as tmp:
        path = Path(tmp) / "affix-rows.png"
        sheet.save(path)
        reading = read(path)
    recovered = []
    warnings = []
    for i, (y, tier) in enumerate(badges):
        start = offsets[i]
        second = " ".join(
            r["text"]
            for r in reading
            if start <= pos(r["y"]) < start + tiles[i].height and pos(r["x"]) < 180
        )
        end = badges[i + 1][0] - 8 if i + 1 < len(badges) else stop
        first = " ".join(text for line_y, text in body if y - 8 <= line_y < end)
        first, second = (
            re.sub(r"\bT[0-9]\b(?:\s*\[[^]]*\])?", "", text).strip()
            for text in (first, second)
        )
        a, b = parse(first), parse(second)
        if (
            tier == "0"
            and grown_candidate
            and (grown_candidate(a) or grown_candidate(b))
        ):
            # An OCR variant closer to the unscaled tier is not necessarily
            # right. Require two exact readings of the same grown roll.
            candidates = [exact_grown(text) for text in (first, second)]
            trusted = any(abs(y - mark) <= 6 for mark in exact_t0_marks) and not any(
                other != "0" and abs(y - mark) <= 6 for mark, other in marks
            )
            chosen = None
            if trusted and candidates[0] and candidates[0] == candidates[1]:
                chosen = first
            elif trusted and any(candidates):
                # Single-row OCR with a different threshold gives a tie-break
                # only if it corroborates one of the first two exact readings.
                with TemporaryDirectory() as tmp:
                    crop = Path(tmp) / "grown-affix-row.png"
                    top = max(0, int(y) - 5)
                    height = tiles[i].height // 3
                    tile = image.crop(
                        (first_x, top, min(image.width, first_x + 395), top + height)
                    )
                    tile.resize((tile.width * 4, tile.height * 4)).getchannel(
                        "R"
                    ).point(lambda v: 255 if v > 172 else 0).save(crop)
                    third = " ".join(
                        row["text"]
                        for row in sorted(read(crop), key=lambda row: pos(row["y"]))
                        if pos(row["x"]) < 240
                    )
                check = exact_grown(
                    re.sub(r"\bT[0-9]\b(?:\s*\[[^]]*\])?", "", third).strip()
                )
                if check:
                    chosen = next(
                        (
                            text
                            for text, value in zip((first, second), candidates)
                            if value == check
                        ),
                        None,
                    )
            if chosen:
                recovered.append(chosen + " T0")
            else:
                warnings.append({"row": i + 1, "tier": "T0", "text": first or second})
            continue
        reliable = a.keys() & b.keys()
        if any(a[k] == b[k] for k in reliable):
            continue
        candidates = [
            (text, matches)
            for text, matches in ((first, a), (second, b))
            if any(valid(k, v, tier) for k, v in matches.items())
        ]
        if len(candidates) == 1:
            recovered.append(candidates[0][0].split(" T" + tier)[0] + " T" + tier)
        else:
            warnings.append({"row": i + 1, "tier": "T" + tier, "text": first or second})
    return recovered, warnings
