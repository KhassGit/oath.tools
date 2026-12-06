# Broken Oath market filter evidence

Checked with the installed Patch 102 game data, Steam build 27148559.

| Source | What it establishes |
| --- | --- |
| `Online/market_filters.json` | `Types` map chip IDs to `Slots` and `Kinds`; `Classes` specify attributes; `OffHandNeeds` contains the Quiver → Bow relationship. The documented `p_bases` field is a list of matching base IDs, not the modifier text grammar. |
| `UI/guide30.json`, `c30_cpp_ModsTip95q` | Commas mean AND. A number followed by + is a minimum. A tier suffix follows the full modifier name. Sockets, Potential and Grade read item-level fields; Truesworn and Riven are native shorthands for separate item conditions. |
| `Items/affixes.json`, `Items/affixes_riven95.json`, `Items/stat_text.json` | Identifies the scalar Life, Fire Resistance and all-skill-level families. The item descriptions and stable affix IDs are not themselves a specification of the market parser. |
| Current Settler Wagon screenshot | The Market → Buy surface displayed the full `Level of all Skill Gems` input. Windows OCR recovered the name and modifier rows; with the tooltip obscuring the bottom row it did not confirm Search. This is a replay, not an end-to-end live submission. |

## Translation decisions

- Emit known full native terms: `Level of all Skill Gems`, `Life 60+`, `Fire Resistance T1`. No fuzzy matches or prefixes.
- A native minimum is not equivalent to an exact overlay socket count. Preview may offer Sockets 4+ as a broader query, but it keeps Sockets = 4 in the conditions not transferred exactly and requires the explicit broader-search button.
- A maximum, an exact lower tier without demonstrated equivalence, a weighted or optional group, and source-specific constraints stay overlay-only. For a supported scalar range, the preview can keep its minimum and disclose that the full range will not transfer. A COUNT requiring every enabled rule is equivalent to AND; other COUNT constraints are not flattened. No API request or game process read is needed to generate the preview.
- The Windows action clicks the verified Buy form's Clear button to reset current filters, not saved searches. It checks both text placeholders after the reset, writes the supported terms, and only clicks Search when the same form confirms both text fields and the button.
- Before enabling in a public release, reproduce the real change in listings from an AND query, a minimum and a tier, without any transaction.

## Live Buy form verification

In the open v2 market on Steam build 27148559, the guarded adapter entered and submitted the full query Life 60+, Fire Resistance T1. The game changed from 886 listings to 3. No listing was opened or purchased, and no search was saved. Before the fix, Windows OCR misread the Search button and the T1 glyph, and the adapter did not submit. The fixed adapter accepts the observed button reading only beside Clear on the verified Buy row, and recognizes a T1 OCR glyph substitution only after it has successfully sent the exact tier text.

## Patch 103 screenshot regression

Windows OCR correctly read the Oathkeeper Plate Name and the Mods placeholder, but the autocomplete row pushed rarity down and made the old Name detector reject it. The detector now anchors Name to Buy and Mods to the level row. The screenshot replay covers the reset and fresh readback, a single modifier and multiple modifiers, the observed Search OCR alias, and no Search click after a partial translation or a text mismatch. Clear and Search were not clicked in the live Patch 103 game as part of this check. Plain Armour, combined T0 Armour with a roll minimum, and Dexterity do not have verified native labels and matching semantics in these sources.
