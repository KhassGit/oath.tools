"""Stable item identities across local game catalogs; never store item rolls."""

import json
import logging
import os
import re
import tempfile
from pathlib import Path

SCHEMA = 1
MAX_BYTES = 2_000_000
MAX_ROWS = 12000
ID = re.compile(r"[a-z0-9_]{1,120}")


def valid_name(value):
    return isinstance(value, str) and 0 < len(value) <= 180 and value.isprintable()


def identity_rows(bases, uniques):
    base_rows = set()
    for row in bases:
        if not isinstance(row, (tuple, list)) or len(row) != 4:
            continue
        key, name, slot, kind = row
        if (
            isinstance(key, str)
            and ID.fullmatch(key)
            and valid_name(name)
            and isinstance(slot, str)
            and len(slot) <= 50
            and isinstance(kind, str)
            and len(kind) <= 80
        ):
            base_rows.add((key, name, slot, kind))
    unique_rows = set()
    for row in uniques:
        if not isinstance(row, (tuple, list)) or len(row) != 4:
            continue
        key, name, base, primal = row
        if (
            isinstance(key, str)
            and ID.fullmatch(key)
            and valid_name(name)
            and isinstance(base, str)
            and ID.fullmatch(base)
            and type(primal) is bool
        ):
            unique_rows.add((key, name, base, primal))
    return base_rows, unique_rows


def load_identity_history(path):
    try:
        if path.stat().st_size > MAX_BYTES:
            return set(), set()
        data = json.loads(path.read_bytes())
        if (
            not isinstance(data, dict)
            or data.get("schema") != SCHEMA
            or not all(
                isinstance(data.get(key), list) and len(data[key]) <= MAX_ROWS
                for key in ("bases", "uniques")
            )
        ):
            return set(), set()
        return identity_rows(data["bases"], data["uniques"])
    except (OSError, ValueError):
        return set(), set()


def save_identity_history(path, bases, uniques):
    if max(len(bases), len(uniques)) > MAX_ROWS:
        return
    body = json.dumps(
        {"schema": SCHEMA, "bases": sorted(bases), "uniques": sorted(uniques)},
        ensure_ascii=False,
        separators=(",", ":"),
    ).encode()
    if len(body) > MAX_BYTES:
        return
    temporary = None
    try:
        path.parent.mkdir(parents=True, exist_ok=True)
        with tempfile.NamedTemporaryFile(dir=path.parent, delete=False) as file:
            temporary = Path(file.name)
            file.write(body)
        os.replace(temporary, path)
    except OSError:
        logging.getLogger(__name__).debug(
            "Item identity history unavailable", exc_info=True
        )
    finally:
        if temporary is not None:
            try:
                temporary.unlink(missing_ok=True)
            except OSError:
                pass
