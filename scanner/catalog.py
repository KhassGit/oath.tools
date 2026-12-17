"""Read English item names, affixes and stat templates from the player's game."""

import json
import logging
import math
import os
import re
import winreg
from pathlib import Path

from item_identity import identity_rows, load_identity_history, save_identity_history


def item_dir():
    paths = []
    if os.environ.get("BROKEN_OATH_ITEMS"):
        paths.append(Path(os.environ["BROKEN_OATH_ITEMS"]))
    libraries = []
    try:
        with winreg.OpenKey(winreg.HKEY_CURRENT_USER, r"Software\Valve\Steam") as key:
            libraries.append(Path(winreg.QueryValueEx(key, "SteamPath")[0]))
    except OSError:
        pass
    libraries.append(
        Path(os.environ.get("ProgramFiles(x86)", "C:/Program Files (x86)")) / "Steam"
    )
    for library in list(libraries):
        try:
            vdf = (library / "steamapps/libraryfolders.vdf").read_text(encoding="utf8")
            libraries.extend(
                Path(v.replace("\\\\", "\\"))
                for v in re.findall(r'"path"\s*"([^"]+)"', vdf)
            )
        except OSError:
            pass
    for lib in libraries:
        paths.extend(
            sorted(
                (lib / "steamapps/common").glob("Broken Oath*/BrokenOath/Data/Items")
            )
        )
    valid = [p for p in paths if (p / "item_bases.json").is_file()]
    if (
        valid
        and os.environ.get("BROKEN_OATH_ITEMS")
        and valid[0] == Path(os.environ["BROKEN_OATH_ITEMS"])
    ):
        return valid[0]

    def build(p):
        try:
            return int(
                json.loads((p.parent / "Gameplay/changed_patch.json").read_bytes())[
                    "patch"
                ]
            )
        except (OSError, ValueError, TypeError, KeyError):
            return 0

    return max(valid, key=build, default=None)


PRIMAL_UNIQUES = set()
BASE_TAGS = {}
BASE_TYPES = {}
BASE_HINTS = {}
BASE_FILTERS = {}
BASE_IMPLICITS = {}
AFFIX_DEFS = {}
SOCKET_RUNES = {}
UNIQUE_FLAVOUR = {}
BASE_NAME_ALIASES = {}
UNIQUE_NAME_ALIASES = {}
CATALOG_MODE = "unavailable"
_INSTALLED_CATALOG = None
_CORE_INPUTS = ("item_bases", "uniques", "stat_text", "affixes")
_OPTIONAL_INPUTS = (
    "affixes_riven95",
    "affixes_pen95",
    "affixes_vowfx98",
    "mythic_lines",
    "runes",
)
MUTABLE_CATALOG = (
    PRIMAL_UNIQUES,
    BASE_TAGS,
    BASE_TYPES,
    BASE_HINTS,
    BASE_FILTERS,
    BASE_IMPLICITS,
    AFFIX_DEFS,
    SOCKET_RUNES,
    UNIQUE_FLAVOUR,
)


def is_socket_rune(base):
    return base.startswith("rune_") and base[5:] in SOCKET_RUNES


def display_number(value):
    if not isinstance(value, float):
        return str(value)
    if 0 < abs(value) < 0.01:
        return format(value, ".2g")
    return format(value, ".2f").rstrip("0").rstrip(".") or "0"


def search_template(text):
    return re.sub(r"\{n\}\|plural\(one=([^,]+),other=([^)]+)\)", r"\2", text)


def render_mod(template, first, second=0):
    text = re.sub(
        r"\{n\}\|plural\(one=([^,]+),other=([^)]+)\)",
        lambda m: m[1] if abs(first) == 1 else m[2],
        template,
    )
    text = text.replace("{v}", display_number(first)).replace(
        "{n}", display_number(first)
    )
    return re.sub(
        r"\b[XY]\b", lambda m: display_number(first if m[0] == "X" else second), text
    )


def _steam_revision(folder):
    # A Steam installation has an authoritative completion boundary. A quiet
    # filesystem alone cannot tell a paused update from a completed one.
    if len(folder.parents) < 3:
        return None
    install = folder.parents[2]
    common = install.parent
    if (
        common.name.casefold() != "common"
        or common.parent.name.casefold() != "steamapps"
    ):
        return None
    # Steam Playtest is a separate app even when both builds share a library.
    playtest = install.name.casefold() == "broken oath playtest"
    app_id = "5461470" if playtest else "5452900"
    manifest = common.parent / f"appmanifest_{app_id}.acf"
    with manifest.open(encoding="utf-8-sig") as file:
        body = file.read(65537)
    if len(body) > 65536:
        raise ValueError("Invalid Steam installation manifest")

    def values(key):
        return re.findall(r'^\s*"' + key + r'"\s+"([^"]+)"\s*$', body, re.MULTILINE)

    names, builds = values("installdir"), values("buildid")
    ids = values("appid")
    if (
        ((playtest or ids) and ids != [app_id])
        or len(names) != 1
        or names[0].casefold() != install.name.casefold()
        or len(builds) != 1
        or not re.fullmatch(r"[1-9][0-9]{0,14}", builds[0])
        or values("StateFlags") != ["4"]
    ):
        raise ValueError("Steam game update incomplete or unverified")
    return builds[0]


def _revision(folder):
    paths = [folder / f"{name}.json" for name in (*_CORE_INPUTS, *_OPTIONAL_INPUTS)]
    paths.append(folder.parent / "Gameplay/changed_patch.json")
    versions = [_steam_revision(folder)]
    for i, path in enumerate(paths):
        try:
            stat = path.stat()
        except FileNotFoundError:
            if i < len(_CORE_INPUTS):
                raise
            versions.append(None)
        else:
            versions.append(
                (stat.st_mtime_ns, stat.st_ctime_ns, stat.st_size, stat.st_ino)
            )
    return tuple(versions)


def catalog_is_current():
    if _INSTALLED_CATALOG is None:
        return False
    folder, revision = _INSTALLED_CATALOG
    try:
        return _revision(folder) == revision
    except (OSError, ValueError):
        return False


def _load_installed(folder):
    bases, uniques, labels = {}, {}, {}

    def read(name):
        p = folder / (name + ".json")
        return json.loads(p.read_text(encoding="utf-8-sig")) if p.exists() else {}

    templates = {v["Key"]: v["Text"] for v in read("stat_text").get("texts", [])}
    ordinary = read("affixes").get("affixes")
    if (
        not templates
        or not isinstance(ordinary, list)
        or not any(
            isinstance(row, dict) and row.get("Id") and isinstance(row.get("Mod"), dict)
            for row in ordinary
        )
    ):
        raise ValueError("Incomplete installed modifier tables")

    def describe(m):
        stat = m.get("Stat", "")
        tags = [t for t in m.get("Tags", []) if t != "Gem"]
        key = stat + "." + m.get("Mode", "")
        text = m.get("Text") or next(
            (
                templates[k]
                for k in (
                    [key + "+" + "+".join(tags), key + "+" + tags[0], key + "+"]
                    if tags
                    else []
                )
                + [key]
                if k in templates
            ),
            "",
        )
        tag = " ".join(tags)
        text = (
            text.replace("{skills}", tag + " Skills")
            .replace("{tags}", tag)
            .replace("{v}", "X")
            .replace("{abs}", "X")
            .replace("{v2}", "Y")
        )
        for i, word in enumerate(m.get("Tags", [])):
            text = text.replace("{tag" + str(i) + "}", word)
        text = text.replace("Holy Holy Damage", "Holy Damage").removesuffix(
            " (not Heralds)"
        )
        return " ".join(
            re.sub(
                r"(?<![\w.])-?\d+\.\d{4,}", lambda n: display_number(float(n[0])), text
            ).split()
        )

    base_rows = read("item_bases").get("bases")
    unique_rows = read("uniques").get("uniques")
    if (
        not isinstance(base_rows, list)
        or not base_rows
        or not isinstance(unique_rows, list)
    ):
        raise ValueError("Unsupported local item catalog layout")
    for b in base_rows:
        bases[b["Id"].lower()] = b["Name"]
        kind = b.get("TypeName") or b.get("Class") or b.get("Slot", "")
        BASE_TYPES[b["Id"].lower()] = kind
        defences = [
            key
            for key in ("Armour", "Evasion", "EnergyShield")
            if b.get(key, 0) > 0 or key in b.get("Tags", [])
        ]
        stats_map = {
            key: b[key]
            for key in (
                "DamageMin",
                "DamageMax",
                "AttacksPerSecond",
                "Crit",
                "Armour",
                "EnergyShield",
                "Evasion",
                "Block",
                "Level",
                "ReqStr",
                "ReqDex",
                "ReqInt",
            )
            if key in b
        }
        if all(
            key in stats_map for key in ("DamageMin", "DamageMax", "AttacksPerSecond")
        ):
            stats_map["DPS"] = (
                (b["DamageMin"] + b["DamageMax"]) * b["AttacksPerSecond"] / 2
            )
        BASE_FILTERS[b["Id"].lower()] = [b.get("Slot", ""), defences, stats_map]
        stats = "/".join(
            stat.upper() for stat in ("Int", "Str", "Dex") if b.get("Req" + stat, 0) > 0
        )
        BASE_HINTS[b["Id"].lower()] = " ".join(
            filter(None, ("Helmet" if kind == "Helm" else kind, stats))
        )
        BASE_IMPLICITS[b["Id"].lower()] = [
            render_mod(describe(m), m.get("Value", 0), m.get("Value2", 0))
            for m in b.get("Implicits", [])
        ]
        BASE_TAGS[b["Id"].lower()] = set(b.get("Tags", []))
    for u in unique_rows:
        UNIQUE_FLAVOUR[u["Id"].lower()] = u.get("Flavour", "")
        if u.get("Primal"):
            PRIMAL_UNIQUES.add(u["Id"].lower())
        uniques[u["Id"].lower()] = [
            u["Name"],
            u["BaseId"].lower(),
            [
                describe(
                    {**a["Mod"], "Text": a.get("Text") or a["Mod"].get("Text", "")}
                )
                for a in u.get("Mods", [])
            ],
        ]

    def number(value):
        return (
            type(value) in (int, float) and abs(value) <= 1e15 and math.isfinite(value)
        )

    def valid_tier(tier):
        if not isinstance(tier, dict):
            return False
        for lo, hi in (("Min", "Max"), ("Min2", "Max2")):
            if lo == "Min2" and lo not in tier and hi not in tier:
                continue
            if (
                not number(tier.get(lo))
                or not number(tier.get(hi))
                or tier[lo] > tier[hi]
            ):
                return False
        return type(tier.get("ILvl", 0)) is int and tier.get("ILvl", 0) >= 0

    for name in (
        "affixes",
        "affixes_riven95",
        "affixes_pen95",
        "affixes_vowfx98",
        "mythic_lines",
    ):
        rows = ordinary if name == "affixes" else None
        if rows is None:
            data = read(name)
            rows = data.get("affixes", data.get("lines"))
            if rows is None and not (folder / f"{name}.json").exists():
                continue
        if not isinstance(rows, list):
            raise TypeError(f"Unsupported modifier table: {name}")
        for a in rows:
            if (
                not isinstance(a, dict)
                or not isinstance(a.get("Id"), str)
                or not a["Id"]
                or not isinstance(a.get("Mod"), dict)
                or any(
                    not isinstance(a.get(key, []), list)
                    or not all(isinstance(tag, str) for tag in a.get(key, []))
                    for key in ("BaseTags", "ExcludeTags")
                )
                or not isinstance(a.get("Tiers"), list)
                or not all(valid_tier(tier) for tier in a["Tiers"])
                or a["Id"].lower() in AFFIX_DEFS
            ):
                raise ValueError(f"Unsupported modifier row: {name}")
            labels[a["Id"].lower()] = describe(a["Mod"])
            AFFIX_DEFS[a["Id"].lower()] = a
    runes = read("runes")
    if (folder / "runes.json").exists() and (
        not isinstance(runes, dict)
        or not any(key in runes for key in ("runes", "jewels"))
        or not all(isinstance(runes.get(key, []), list) for key in ("runes", "jewels"))
    ):
        raise ValueError("Unsupported rune table")
    for row in runes.get("runes", []) + runes.get("jewels", []):
        key = row["Id"].lower()
        bases["rune_" + key] = row["Name"]
        SOCKET_RUNES[key] = {
            "name": row["Name"],
            "effects": {
                kind: [describe(m) for m in row.get(kind, [])]
                for kind in ("Weapon", "Armour")
            },
        }
    return bases, uniques, labels


def _bundled_catalog():
    here = Path(__file__).resolve().parent
    for candidate in (
        here / "cubeItems.json",
        here.parent / "desktop/guides/cubeItems.json",
    ):
        try:
            data = json.loads(candidate.read_bytes())
            if isinstance(data, dict) and all(
                isinstance(data.get(key), list)
                and all(isinstance(row, dict) for row in data[key])
                for key in ("bases", "uniques")
            ):
                return data
        except (OSError, ValueError):
            continue
    return {}


def load(*, bundled_only=False, candidate=None):
    """Prefer current data and keep old names without reusing obsolete mod indices."""
    global CATALOG_MODE, _INSTALLED_CATALOG
    _INSTALLED_CATALOG = None
    for table in MUTABLE_CATALOG:
        table.clear()
    bases, uniques, labels = {}, {}, {}
    folder = candidate[0] if candidate else None if bundled_only else item_dir()
    CATALOG_MODE = "unavailable"
    if folder:
        try:
            before = _revision(folder)
            if candidate and candidate[1] != before:
                raise ValueError("Installed item catalog changed before reading")
            installed = _load_installed(folder)
            if _revision(folder) != before:
                raise ValueError("Installed item catalog changed while reading")
            bases, uniques, labels = installed
            _INSTALLED_CATALOG = (folder, before)
            CATALOG_MODE = "installed"
        except (OSError, ValueError, KeyError, TypeError, AttributeError):
            for table in MUTABLE_CATALOG:
                table.clear()
            logging.getLogger(__name__).debug(
                "Installed item catalog unavailable", exc_info=True
            )

    installed_bases, installed_uniques = identity_rows(
        (
            (key, name, BASE_FILTERS.get(key, [""])[0], BASE_TYPES.get(key, ""))
            for key, name in bases.items()
        ),
        (
            (key, name, base, key in PRIMAL_UNIQUES)
            for key, (name, base, _) in uniques.items()
        ),
    )
    bundle = _bundled_catalog()
    bundled_bases, bundled_uniques = identity_rows(
        (
            (r["id"], r["name"], r.get("slot", ""), r.get("kind", ""))
            for r in bundle.get("bases", [])
        ),
        (
            (
                r["id"],
                r["name"],
                r["base"],
                bool(r.get("primal") or r["id"].endswith("_primal")),
            )
            for r in bundle.get("uniques", [])
        ),
    )
    appdata = None if bundled_only else os.environ.get("LOCALAPPDATA")
    history = (
        Path(appdata) / "BrokenOathPricecheck/item-identity-v1.json"
        if appdata
        else None
    )
    remembered_bases, remembered_uniques = (
        load_identity_history(history) if history else (set(), set())
    )
    if history and folder and CATALOG_MODE == "installed":
        new_bases = remembered_bases | installed_bases
        new_uniques = remembered_uniques | installed_uniques
        if (new_bases, new_uniques) != (remembered_bases, remembered_uniques):
            save_identity_history(history, new_bases, new_uniques)
    for record in bundle.get("bases", []):
        key = record["id"]
        if key in bases:
            continue
        BASE_TAGS.setdefault(key, set(record.get("tags", [])))
        BASE_IMPLICITS.setdefault(key, record.get("implicit", []))
        defences = [
            stat
            for stat in ("Armour", "Evasion", "EnergyShield")
            if stat in BASE_TAGS[key]
        ]
        BASE_FILTERS.setdefault(key, [record.get("slot", ""), defences, {}])
    BASE_NAME_ALIASES.clear()
    UNIQUE_NAME_ALIASES.clear()
    for source in (bundled_bases, remembered_bases, installed_bases):
        for key, name, slot, kind in sorted(source):
            bases.setdefault(key, name)
            BASE_TYPES.setdefault(key, kind)
            BASE_FILTERS.setdefault(key, [slot, [], {}])
            BASE_NAME_ALIASES.setdefault(key, set()).add(name)
    for source in (bundled_uniques, remembered_uniques, installed_uniques):
        for key, name, base, primal in sorted(source):
            if base not in bases:
                continue
            if key not in uniques and primal:
                PRIMAL_UNIQUES.add(key)
            uniques.setdefault(key, [name, base, []])
            UNIQUE_NAME_ALIASES.setdefault(key, set()).add((name, base))
    for record in bundle.get("uniques", []):
        UNIQUE_FLAVOUR.setdefault(record["id"], record.get("flavour", ""))
    if CATALOG_MODE == "unavailable" and bases:
        CATALOG_MODE = "saved"
    return bases, uniques, labels


class CatalogReload:
    """Debounce revisions and retain identity on a failed or incomplete update."""

    def __init__(self):
        self.pending = None
        self.since = 0

    def poll(self, now, *, can_replace=True):
        if catalog_is_current():
            self.pending = None
            return None
        folder = item_dir()
        try:
            candidate = (folder, _revision(folder)) if folder else None
        except (OSError, ValueError):
            candidate = None
        if candidate != self.pending:
            self.pending, self.since = candidate, now
            return None
        if not candidate or now - self.since < 2 or not can_replace:
            return None
        old_mode, old_revision = CATALOG_MODE, _INSTALLED_CATALOG
        tables = (*MUTABLE_CATALOG, BASE_NAME_ALIASES, UNIQUE_NAME_ALIASES)
        original = [table.copy() for table in tables]
        result = load(candidate=candidate)
        if _INSTALLED_CATALOG == candidate:
            self.pending = None
            return result
        self._restore(old_mode, old_revision, tables, original)
        # Retry a malformed revision on change, not once per overlay tick.
        self.since = now + 28
        return None

    @staticmethod
    def _restore(mode, revision, tables, original):
        global CATALOG_MODE, _INSTALLED_CATALOG
        for table, content in zip(tables, original):
            table.clear()
            table.update(content)
        CATALOG_MODE, _INSTALLED_CATALOG = mode, revision
