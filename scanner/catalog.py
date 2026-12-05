"""Read English item names, affixes and stat templates from the player's game."""

import json
import os
import re
import winreg
from pathlib import Path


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


def load():
    bases, uniques, labels = {}, {}, {}
    folder = item_dir()
    if not folder:
        return bases, uniques, labels

    def read(name):
        p = folder / (name + ".json")
        return json.loads(p.read_text(encoding="utf-8-sig")) if p.exists() else {}

    templates = {v["Key"]: v["Text"] for v in read("stat_text").get("texts", [])}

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

    for b in read("item_bases").get("bases", []):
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
    for u in read("uniques").get("uniques", []):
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
    for name in (
        "affixes",
        "affixes_riven95",
        "affixes_pen95",
        "affixes_vowfx98",
        "mythic_lines",
    ):
        data = read(name)
        for a in data.get("affixes", data.get("lines", [])):
            if "Mod" in a and "Id" in a:
                labels[a["Id"].lower()] = describe(a["Mod"])
                AFFIX_DEFS[a["Id"].lower()] = a
    runes = read("runes")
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
