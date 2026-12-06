"""Build the searchable item and drop-rule catalog from the installed game."""

import json
from pathlib import Path


def catalog(data, index):
    items = {}

    def add(group, rows):
        for row in rows:
            uid = row.get("Id", row.get("id"))
            if not uid:
                continue
            items[group, uid] = {
                "id": uid,
                "name": row.get("Name", row.get("name", uid)),
                "group": group,
                "weight": row.get("DropWeight", row.get("Weight")),
                "rates": [],
            }

    def read(file):
        return json.loads((data / file).read_bytes())

    add("Unique", read("Items/uniques.json")["uniques"])
    add("Base", read("Items/item_bases.json")["bases"])
    add("Gem", index["gems"])
    add("Support", read("Gameplay/supports.json")["supports"])
    runes = read("Items/runes.json")
    for group in ("runes", "jewels"):
        add(group, runes[group])
    add("Flask", read("Gameplay/potions.json")["Uniques"])
    lands = {row["Id"]: row["Name"] for row in read("Rifts/biomes.json")["sectors"]}
    for row in read("Items/chase_sources113.json")["Sources"]:
        item = items.get(("Unique", row["Unique"]))
        if item and row.get("OneIn"):
            item["rates"].append(
                {
                    "source": row.get("Boss", row["Source"]),
                    "oneIn": row["OneIn"],
                    "minRL": row.get("MinRL"),
                    "minRT": row.get("MinRivenTier"),
                    **({"land": lands[row["Land"]]} if row.get("Land") else {}),
                    **({"siege": True} if row.get("Siege") else {}),
                    "file": "Items/chase_sources113.json",
                }
            )
    for boss in read("Rifts/bosses.json")["guardians"]:
        item = items.get(("Unique", boss.get("ChaseUnique")))
        if item and boss.get("ChaseChance"):
            item["rates"].append(
                {
                    "source": boss["Name"],
                    "chance": boss["ChaseChance"],
                    "file": "Rifts/bosses.json",
                }
            )
    pinnacle = read("Rifts/pinnacle91.json")
    for boss in pinnacle["Bosses"]:
        item = items.get(("Unique", boss["Own"]))
        if item:
            item["rates"].extend(
                [
                    {
                        "source": boss["Title"],
                        "minRL": pinnacle["UnlockLevel"],
                        "belowRL": pinnacle["UberLevel"],
                        "chance": pinnacle["OwnChance"],
                        "file": "Rifts/pinnacle91.json",
                    },
                    {
                        "source": boss["Title"],
                        "minRL": pinnacle["UberLevel"],
                        "chance": pinnacle["UberOwnChance"],
                        "file": "Rifts/pinnacle91.json",
                    },
                ]
            )
    return list(items.values())


if __name__ == "__main__":
    import sys

    root = Path(__file__).resolve().parents[1] / "desktop/guides"
    rows = catalog(
        Path(sys.argv[1]), json.loads((root / "gameIndex.json").read_bytes())
    )
    (root / "dropCatalog.json").write_text(
        json.dumps(rows, ensure_ascii=False, indent=2) + "\n", encoding="utf8"
    )
