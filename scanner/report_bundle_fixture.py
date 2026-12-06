"""Offline Windows fixture for the same strict reporter path used on capture failure."""

import os
import sys
import time
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont
from pricecheck import recognize
from report_identity import report_image_identity

TITLE = "Pyreheart Signet"
HEADER = "Cinderstone Ring · Unique"
MARKER = "Emberforged: raised to the Core's measure"
EXPECTED = {
    "base": "cinderstone_ring",
    "uid": "u200_pyreheart_signet",
    "rarity": "Unique",
    "source": "ocr",
}


def verify_report_ocr(bases, uniques):
    font = ImageFont.truetype(
        str(Path(os.environ["WINDIR"]) / "Fonts" / "segoeui.ttf"), 28
    )
    fixtures = {
        "emberforged": (
            ("Emberforged Pyreheart", "Signet", HEADER, MARKER),
            {**EXPECTED, "title": f"Emberforged {TITLE}"},
        ),
        "ordinary": ((TITLE, HEADER), {**EXPECTED, "title": TITLE}),
        "contradictory": ((TITLE, HEADER, MARKER), {}),
    }
    for name, (lines, expected) in fixtures.items():
        with Image.new("RGB", (880, 204), "#191d24") as image:
            draw = ImageDraw.Draw(image)
            for i, line in enumerate(lines):
                draw.text((24, 16 + i * 30), line, font=font, fill="#ffffff")
            rows = []

            def record_rows(*, png, rows=rows):
                rows.extend(recognize(png=png))
                return rows

            started = time.monotonic()
            result = report_image_identity(image, record_rows, bases, uniques)
            seconds = time.monotonic() - started
            print(
                f"Packaged synthetic report OCR {name}: {seconds:.2f}s", file=sys.stderr
            )
            if result != expected:
                raise ValueError(
                    f"Packaged report OCR identity check failed: {name}; "
                    f"synthetic rows={rows!r}; actual={result!r}"
                )
    return len(fixtures)
