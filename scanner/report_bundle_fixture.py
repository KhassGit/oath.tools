"""Offline Windows fixture for the same strict reporter path used on capture failure."""

import os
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
        str(Path(os.environ["WINDIR"]) / "Fonts" / "segoeui.ttf"), 32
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
                draw.text((24, 16 + i * 36), line, font=font, fill="#ffffff")
            if report_image_identity(image, recognize, bases, uniques) != expected:
                raise ValueError(f"Packaged report OCR identity check failed: {name}")
    return len(fixtures)
