"""Offline gate for the actual packaged scanner used by the installer."""

import json
import os
from pathlib import Path

import brotli
import catalog
from clipboard_item import parse_item
from market_transport import decode_market_json

EXPECTED = {
    "core-prismatic-ring": ("ct_poison_prismatic_ring", "", "Magic"),
    "sellswords-coat-of-the-adder": ("brigandine_chest_9", "", "Magic"),
    "emberforged-deepwarden-lantern": ("onyx_amulet", "deepwarden_lantern", "Unique"),
    "archon-crown-comparison-replay": ("silk_helm_6", "", "Rare"),
}


def verify(fixture_folder):
    bases, uniques, _ = catalog.load(bundled_only=True)
    for filename, expected in EXPECTED.items():
        export = (Path(fixture_folder) / (filename + ".txt")).read_text(
            encoding="utf-8"
        )
        item = parse_item(
            export,
            bases,
            uniques,
            catalog.BASE_IMPLICITS,
            catalog.BASE_FILTERS,
            catalog.PRIMAL_UNIQUES,
            base_types=catalog.BASE_TYPES,
        )
        if not item or item[:3] != expected:
            raise ValueError(f"Packaged item identity check failed: {filename}")
        if filename == "archon-crown-comparison-replay" and (
            len(item[4]) != 6
            or "+52 to Intelligence" not in item[4]
            or item[5] != ["20% increased Mana Regeneration Rate"]
        ):
            raise ValueError("Packaged scanner dropped rare modifiers near comparison")
    payload = {"listings": [{"base": "onyx_amulet"}]}
    if (
        decode_market_json(brotli.compress(json.dumps(payload).encode()), "br")
        != payload
    ):
        raise ValueError("Packaged Brotli market decoder check failed")
    result = {"pricecheck_bundle": "ok", "exports": len(EXPECTED)}
    if os.environ.get("OATH_CHECK_REPORT_OCR") == "1":
        from report_bundle_fixture import verify_report_ocr

        result["report_ocr_fixtures"] = verify_report_ocr(bases, uniques)
    return result
