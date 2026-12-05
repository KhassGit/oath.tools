"""Project the installed game tables into the schemas consumed by the Wiki and Cube."""

import hashlib
import json
import os
from pathlib import Path
from stat import S_ISREG

import catalog
from boss_locations import boss_locations
from boss_rewards import boss_rewards
from cube_workbook import workbook
from drop_catalog import catalog as drop_catalog
from drop_sources import export as drop_sources
from wiki_inputs import CODE_INPUTS, INPUT_AREAS, input_snapshot


def passive_stat_sources(data):
    tree = json.loads((data / "Gameplay/passive_tree.json").read_bytes())
    grouped = {}
    for node in tree["nodes"]:
        for mod in node.get("Mods", []):
            key = (
                mod["Stat"],
                node["Name"],
                node["Region"],
                mod["Mode"],
                tuple(mod["Tags"]),
                mod["Value"],
            )
            grouped.setdefault(key, set()).add(node["Id"])
    stats = {}
    for (stat, name, region, mode, tags, value), ids in grouped.items():
        stats.setdefault(stat, []).append([name, region, mode, tags, value, len(ids)])
    return stats


def project(data):

    def read(rel):

        return json.loads((data / rel).read_bytes())

    def fields(record, keys):

        return {key: record[key] for key in keys.split() if key in record}

    def tables(name, key):

        paths = [
            data / "Gameplay" / name,
            *sorted((data / "Gameplay/Parts").glob("*/" + name)),
        ]

        return [r for p in paths if p.exists() for r in read(p)[key]]

    os.environ["BROKEN_OATH_ITEMS"] = str(data / "Items")

    build = read("Gameplay/changed_patch.json")["patch"]

    homes = {r["Id"]: r["HomeClasses"] for r in tables("gem_homes.json", "homes")}

    links = read("Gameplay/gem_links113.json")["skills"]

    shop = read("Gameplay/gem_shop30.json")

    signature = {
        r["Id"]: r for r in read("Gameplay/signature_more30.json")["signature"]
    }

    def gem(r, support=False):

        result = {
            "id": r["Id"],
            "name": r["Name"],
            "desc": r.get("Description", ""),
            "tags": r.get("RequiresAnyTag" if support else "Tags", []),
            "stats": fields(
                r,
                "Attribute Level ManaMultiplier ExcludeTags"
                if support
                else "Attribute WeaponKinds DamageType ManaCost SpellMin SpellMax Cooldown Delivery Chains Effectiveness CastTime",
            ),
        }

        if not result["stats"].get("ExcludeTags"):
            result["stats"].pop("ExcludeTags", None)

        unlock = shop["Supports" if support else "Skills"].get(r["Id"])

        if unlock is not None:
            result["stats"]["GemwrightRL"] = unlock

        if not support and r["Id"] in signature:
            spec = signature[r["Id"]]

            result["stats"]["SignatureBonus"] = f"{spec['Class']} · +{spec['More']}%"

        if not support:
            result.update(
                home=homes.get(r["Id"], []),
                links=[v["id"] for v in links.get(r["Id"], [])[:5]],
            )

        return result

    monsters = []

    for r in read("Gameplay/monsters.json")["monsters"]:
        m = fields(
            r,
            "Id Name Role Life DamageMin DamageMax Armour XP WalkSpeed RunSpeed ChaseSpeed AggroRadius StaggerResist PreferredRange Family SplitCount SplitInto Resist bGuardian",
        )

        m["Attacks"] = [
            fields(a, "Kind Range Reach Lunge Angle Damage Cooldown")
            for a in r.get("Attacks", [])
        ]

        monsters.append(m)

    cube = read("Items/cube_recipes.json")

    recipes = []

    for r in cube["recipes"]:
        recipes.append(
            {
                "id": r["Id"],
                "recipe": r["Name"],
                "family": r["Family"],
                "op": r["Op"],
                "ingredients": r.get("Recipe83", r.get("Recipe", "")),
                "outcome": r.get("Result83", r.get("Result", "")),
                "keeps": r.get("Keeps", ""),
                "uses": r.get("UsesUp83", r.get("UsesUp", "")),
                "rules": fields(
                    r,
                    "Count MinTier MaxTier JewelTier JewelMaxTier Jewels RuneTier Runes Rarity RuneSet OutTier Families Oathmark",
                ),
            }
        )

    words = [
        [r["Name"], " → ".join(v.title() for v in r["Runes"]), ", ".join(r["Bases"])]
        for r in read("Items/runewords.json")["runewords"]
        if "Sealed98" not in r
    ]

    forge = read("Gameplay/forge.json")

    v2 = read("Gameplay/forge_v2.json")

    operations = []

    for r in forge["Recipes"]:
        key = r["Id"]

        costs = [[r["Mat"], r["MatCost"]]]

        if r.get("Mat2"):
            costs.append([r["Mat2"], r["Mat2Cost"]])

        operations.append(
            {
                "id": key,
                "name": r["Name"],
                "kind": r["Kind"],
                "group": r["Group"],
                "text": r["Text"],
                "costs": costs,
                "potential": r.get("Potential"),
                "unlock": r.get("FoundIn", ""),
                "v2cost": v2["Cost"].get(key),
                "v2rl": v2["Unlock"].get(key),
                "secret": key in v2["Secret"],
                "affixes": r.get("Affixes", []),
                "grade": r.get("Tier", 1),
            }
        )

    forge_data = {
        "materials": [
            {"id": m["Id"], "name": m["Name"], "text": m["Text"]}
            for m in forge["Materials"]
        ],
        "recipes": operations,
    }

    guide_rows = read("UI/guide30.json")["Rows"]

    notes = [
        {
            "id": "codex-" + r["Id"],
            "title": r["Title"],
            "notes": [["In-game guide|Игровой справочник", r["Text"]]],
        }
        for r in guide_rows
        if r.get("Text") and r.get("Title")
    ]

    def article(key, title, rows):

        if rows:
            notes.append({"id": "game-" + key, "title": title, "notes": rows})

    article(
        "dragonling-aspects",
        "Dragonling aspects|Аспекты дракончика",
        [
            [r["Name"], r["Text"]]
            for r in read("Gameplay/dragonling.json")["Aspects"]
            if r.get("Text")
        ],
    )

    article(
        "rift-lessons",
        "Rupture progression|Прогресс в Разломах",
        [
            [f"RL {r['RL']} · {r['Name']}", r.get("Text") or r["Hint"]]
            for r in read("Gameplay/learn95.json")["Steps"]
            if r.get("Text") or r.get("Hint")
        ],
    )

    article(
        "campaign-zones",
        "Campaign zones|Зоны кампании",
        [
            [r["Name"], r["StartObjective"]]
            for r in read("Zones/zones.json")["zones"]
            if r.get("StartObjective")
        ],
    )

    changes = read("Gameplay/changed_patch.json")

    nodes = {r["Id"]: r for r in read("Gameplay/passive_tree.json")["nodes"]}

    article(
        "patch",
        "Game patch|Патч игры",
        [
            [
                group,
                ", ".join(
                    catalogue[k].get("Name", k) if k in catalogue else k
                    for k in changes.get(kind, {})
                ),
            ]
            for kind, group, catalogue in [
                (
                    "skills",
                    "Skills|Умения",
                    {r["Id"]: r for r in tables("skills.json", "skills")},
                ),
                (
                    "supports",
                    "Supports|Поддержки",
                    {r["Id"]: r for r in tables("supports.json", "supports")},
                ),
                ("nodes", "Passives|Пассивные умения", nodes),
            ]
            if changes.get(kind)
        ],
    )

    curves = read("Gameplay/scaling.json")
    flow = read("Rifts/bosses.json")["Flow"]
    scaling = {
        key: {k: curves[key][k] for k in ("K", "P")}
        for key in ("MonsterLife", "MonsterDamage", "MonsterXp")
    }
    scaling.update(
        {
            k: curves[k]
            for k in (
                "EarlyMonsterDamage",
                "EarlyBossDamage",
                "MonsterArmourPerLevel",
                "MonsterResistPerLevel",
                "MonsterResistMax",
            )
        }
    )
    scaling["guardianDps"] = (
        flow["ModelDpsByRLR65"] if flow["R65"]["Curves"] else flow["ModelDpsByRL"]
    )
    return {
        "scaling": scaling,
        "build": build,
        "forge": forge_data,
        "notes": notes,
        "words": words,
        "passiveStatSources": passive_stat_sources(data),
        "gems": [gem(r) for r in tables("skills.json", "skills") if r["Id"] in homes],
        "supports": [gem(r, True) for r in tables("supports.json", "supports")],
        "monsters": monsters,
        "recipes": recipes,
        "vows": cube["Rules"]["Vows83"],
        "items": workbook(),
        "drops": drop_sources(data),
    }


REVISION_SCHEMA = "file-metadata-v1"


def revision(data):
    """Match desktop/wiki-data.cjs; this is not the formula input digest."""
    files = {f"../{key}": data.parent / key for key in CODE_INPUTS}
    for area in INPUT_AREAS:
        for folder, directories, names in os.walk(data / area):
            parent = Path(folder)
            is_junction = getattr(parent, "is_junction", None)
            if is_junction is not None:
                directories[:] = [
                    name for name in directories if not (parent / name).is_junction()
                ]
            for name in names:
                if name.lower().endswith(".json"):
                    path = parent / name
                    files[path.relative_to(data).as_posix()] = path

    digest = hashlib.sha256()
    for key in sorted(files, key=lambda value: value.encode("utf-8")):
        try:
            info = files[key].stat()
        except FileNotFoundError:
            continue
        if S_ISREG(info.st_mode):
            digest.update(f"{key}\0{info.st_size}\0{info.st_mtime_ns}\0".encode())
    return digest.hexdigest()


def installed():

    folder = catalog.item_dir()

    if not folder:
        return None

    data = folder.parent

    before = revision(data)

    result = project(data)
    result["inputDigest"] = input_snapshot(data)["inputDigest"]
    result.update(
        bossRewards=boss_rewards(data),
        bossLocations=boss_locations(data),
        dropCatalog=drop_catalog(data, result),
        guardianRules={
            k: v
            for k, v in json.loads((data / "Gameplay/scaling.json").read_bytes())[
                "Loot"
            ].items()
            if k in ("GuardianUniqueChance", "UniqueFromML", "RarityUniqueShare")
        },
    )

    if revision(data) != before:
        raise RuntimeError("Game data changed during import")

    return dict(
        root=str(data), revision=before, revisionSchema=REVISION_SCHEMA, **result
    )
