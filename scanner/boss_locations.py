import json
from pathlib import Path


def boss_locations(data):
    def read(name):
        return json.loads((data / "Rifts" / name).read_bytes())

    zones = read("biomes.json")["variants"]
    raids = [r for r in read("sigils.json")["Recipes113"] if "raiders" in r["SigilIds"]]
    locations = {}
    for boss in read("bosses.json")["guardians"]:
        eligible = [
            z
            for z in zones
            if z.get("bShipped")
            and any(row["Guardian"] == boss["Id"] for row in z.get("GuardianPool", []))
        ]
        if eligible:
            locations[boss["Name"]] = {
                "zones": [z["Name"] for z in eligible],
                "raidMaps": {
                    r["Name"]: [z["Name"] for z in eligible if z["Id"] in r["LandIds"]]
                    for r in raids
                    if any(z["Id"] in r["LandIds"] for z in eligible)
                },
                "signature": boss.get("SignatureUniques", []),
            }
    rules = read("pinnacle91.json")
    try:
        atlas_nodes = read("atlas_tree107.json")["Nodes"]
    except (OSError, KeyError, ValueError):
        atlas_nodes = []
    reward_stats = {"Rarity", "GuardRolls", "GuardRares"}
    pinnacle_atlas = []
    for node in atlas_nodes:
        effects = [
            [effect["Stat"], effect["V"]]
            for effect in node.get("Effects", [])
            if effect.get("Where") == "pinnacle"
            and effect.get("Stat") in reward_stats
            and isinstance(effect.get("V"), (int, float))
            and effect["V"] > 0
        ]
        if effects:
            pinnacle_atlas.append({"name": node["Name"], "effects": effects})
    for boss in rules["Bosses"]:
        locations[boss["Title"]] = {
            "alias": boss["Id"].replace("_", " ").title(),
            "land": next(z["Name"] for z in zones if z["Id"] == boss["Land"]),
            "fragment": boss["Fragment"],
            "need": rules["Need"],
            "unlock": rules["UnlockLevel"],
            "fragmentLevel": rules["DropFromLevel"],
            "fragmentChance": rules.get("FragChance"),
            "fragmentEvery": rules.get("MilestoneEvery"),
            "fragmentMilestoneFirst": rules.get("MilestoneFirst", False),
            "atlasPinnacle": pinnacle_atlas,
            "own": boss["Own"],
            "chance": rules["OwnChance"],
            "uber": rules["UberOwnChance"],
            "uberLevel": rules["UberLevel"],
            "uberNeedTier": rules.get("UberNeedTierNG"),
        }
    return locations


if __name__ == "__main__":
    import sys

    path = Path(__file__).resolve().parents[1] / "desktop/guides/bossLocations.json"
    path.write_text(
        json.dumps(boss_locations(Path(sys.argv[1])), indent=2) + "\n", encoding="utf8"
    )
