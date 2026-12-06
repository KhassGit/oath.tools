"""Offline Windows fixture for the same strict reporter path used on capture failure."""

import os
import sys
import time
from pathlib import Path

from clipboard_item import parse_item
from PIL import Image, ImageDraw, ImageFont
from report_identity import clipboard_result_with_report_image, report_image_identity
from report_ocr import PreparedReportOcr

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
    ocr = PreparedReportOcr()
    started = time.monotonic()
    try:
        # Model entering the game before pressing the capture shortcut.
        ocr.prepare()
        if ocr.ready is None or not ocr.ready.result(timeout=12):
            raise RuntimeError("Packaged Windows OCR preparation failed")
        print(
            f"Packaged report OCR readiness: {time.monotonic() - started:.2f}s",
            file=sys.stderr,
        )
        return verify_report_cases(bases, uniques, ocr.recognize)
    finally:
        ocr.close()


def verify_report_cases(bases, uniques, recognize):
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

            report_image = image
            if name == "emberforged":
                copied, report_image = clipboard_result_with_report_image(
                    "Game export with an unsupported format",
                    lambda text: parse_item(text, bases, uniques, {}, {}),
                    lambda image=image: image,
                    None,
                )
                if copied or report_image is not image:
                    raise ValueError(
                        "Malformed clipboard did not select the synthetic tooltip"
                    )
            started = time.monotonic()
            result = report_image_identity(report_image, record_rows, bases, uniques)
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
