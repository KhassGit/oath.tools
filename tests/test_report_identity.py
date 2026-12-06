import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scanner"))

from clipboard_item import parse_item
from report_identity import (
    clipboard_result_with_report_image,
    report_image_identity,
    tooltip_identity,
)

BASES = {"cinderstone_ring": "Cinderstone Ring", "onyx_amulet": "Onyx Amulet"}
UNIQUES = {
    "u200_pyreheart_signet": ("Pyreheart Signet", "cinderstone_ring", []),
    "lantern": ("Deepwarden's Lantern", "onyx_amulet", []),
}


def row(text, y, x=100):
    return {"text": text, "x": x, "y": y}


def forged():
    return [
        row("Emberforged Pyreheart", 40),
        row("Signet", 60),
        row("Cinderstone Ring · Unique", 80),
        row("Emberforged: raised to the Core's measure", 100),
    ]


class ReportIdentity(unittest.TestCase):
    def identify(self, lines):
        return tooltip_identity(lines, BASES, UNIQUES)

    def test_report_image_passes_png_in_memory_to_the_identity_parser(self):
        class Fixture:
            def save(self, stream, *, format):
                self.format = format
                stream.write(b"synthetic-pixels")

        image = Fixture()

        def recognize(*, png):
            self.assertEqual(png, b"synthetic-pixels")
            return forged()

        item = report_image_identity(image, recognize, BASES, UNIQUES)
        self.assertEqual(image.format, "PNG")
        self.assertEqual(item["title"], "Emberforged Pyreheart Signet")

    def test_malformed_nonempty_clipboard_can_use_exact_visible_tooltip(self):
        class Fixture:
            def save(self, stream, *, format):
                assert format == "PNG"
                stream.write(b"synthetic-pixels")

        for snapshot_text in ("", "Game export with an unsupported format"):
            parsed, image = clipboard_result_with_report_image(
                snapshot_text,
                lambda text: parse_item(text, BASES, UNIQUES, {}, {}),
                Fixture,
                None,
            )
            self.assertIsNone(parsed)
            self.assertIsNotNone(image)
            item = report_image_identity(image, lambda *, png: forged(), BASES, UNIQUES)
            self.assertEqual(item["title"], "Emberforged Pyreheart Signet")
            self.assertEqual(item["source"], "ocr")

    def test_valid_clipboard_or_untrusted_game_window_never_takes_report_screenshot(
        self,
    ):
        def parse(text):
            return parse_item(text, BASES, UNIQUES, {}, {})

        def forbidden():
            self.fail("unexpected report screenshot")

        parsed, image = clipboard_result_with_report_image(
            "Pyreheart Signet\nCinderstone Ring · Unique", parse, forbidden, None
        )
        self.assertEqual(
            parsed[:3], ("cinderstone_ring", "u200_pyreheart_signet", "Unique")
        )
        self.assertIsNone(image)
        for detail in ("foreground-lost", "clipboard-owner-mismatch"):
            self.assertEqual(
                clipboard_result_with_report_image(
                    "Untrusted text", parse, forbidden, detail
                ),
                (None, None),
            )

    def test_exact_forged_variant_is_preserved(self):
        item = self.identify(forged())
        self.assertEqual(item["uid"], "u200_pyreheart_signet")
        self.assertEqual(item["title"], "Emberforged Pyreheart Signet")
        self.assertEqual(item["source"], "ocr")

    def test_does_not_guess_at_incomplete_or_fuzzy_headers(self):
        self.assertEqual(self.identify(forged()[:-1]), {})
        missing_title_prefix = [row("Pyreheart Signet", 60), *forged()[2:]]
        self.assertEqual(self.identify(missing_title_prefix), {})
        ordinary = self.identify(missing_title_prefix[:-1])
        self.assertEqual(ordinary["title"], "Pyreheart Signet")
        self.assertEqual(
            self.identify(
                [row("Pyrehaart Signet", 60), row("Unique Cinderstone Ring", 80)]
            ),
            {},
        )
        self.assertEqual(self.identify([row("Pyreheart Signet", 60)]), {})

    def test_multiple_tooltips_are_ambiguous_unless_equipped_is_excluded(self):
        other = [
            row("Deepwarden's Lantern", 60, 400),
            row("Unique Onyx Amulet", 80, 400),
        ]
        self.assertEqual(self.identify(forged() + other), {})
        self.assertEqual(
            self.identify(forged() + other + [row("Currently Equipped", 28, 400)])[
                "uid"
            ],
            "u200_pyreheart_signet",
        )


if __name__ == "__main__":
    unittest.main()
