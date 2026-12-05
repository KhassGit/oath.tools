# Ladder and build valuations

[Project overview](../README.md)

Open **Ladder** to explore public SC Trade characters. Select a hero to inspect equipment, linked skills, gem levels, passives and ascendancy. **Open in Builder** opens the character planner in your browser with that hero's gear, skills and tree loaded. From a unique item's market listings, choose **Who wears it** to see matching heroes and their main skills.

![Ladder character with item and build valuations](ladder-character-profile.png)

## Equipment valuation

Gear estimates use the median asking price of listings denominated in Gloomsilver or Rivenstone. Uniques match by base and exact variant. Other items require the same base, rarity and affix IDs, with at most one tier of difference where known. Individual rolls, socketed runes and crafting costs are not priced separately. The total includes priced pieces only. Coverage and comparable listing counts show how much evidence is available.

Expand any equipment slot to see up to twelve comparable listings, including partial matches. Open an offer to compare the hero’s rolled modifier (left) with the listing’s roll (right). Offers are ranked by variant, shared affixes and similar tiers. Prices retain the seller’s original currency. The profile shows a strict subtotal and a second total including estimates. Each remaining piece uses the median of all equally close priced offers on its base and rarity. Base-only comparisons are labelled separately. Pieces without a convertible offer remain unpriced. If a unique lacks a strict live price, a dated median for the same unique variant from the last 30 UTC days takes priority over partial comparisons. Historical estimates count only toward the inclusive total. Right-click the tray icon and choose **Ladder** to open the rankings directly.

![Comparing a ladder item with partially matching offers](gear-comparables.png)

## Rankings and skills

The native ladder includes clickable league meta, filters for class, main skill, used gem, unique and base, and sorting by rank, Rupture, level or measured Guardian DPS.

Click **Sim DPS** to sort the full filtered ladder before pagination. This hourly estimate runs Broken Oath Builder’s boss simulation at the hero’s Rupture level. Hover for the unrounded display value and simulated skill. Unavailable estimates appear as a dash at the bottom. Character skill cards show gem levels, linked supports and triggered skills with Builder artwork and names.

![Character skills and linked supports](ladder-skills.png)

![Ladder meta and filters](ladder-meta.png)

The character table estimates gear in Rivenstones using the latest available snapshot median for the same base, rarity and unique variant. The fraction counts priced items out of all equipped items, including repeated slots. Unpriced items are omitted. Open a character to compare individual rolls.

![Gear estimates and coverage in the Ladder table](ladder-values.png)

Click **Gear value** for the most expensive builds across every page of the filtered ladder. Click again for ascending order. Characters without a priced item stay at the end. The shared ladder index includes equipment keys for immediate ranking.

![Full ladder sorted by gear value](ladder-value-sort.png)

## Wayback

Choose a saved UTC date next to the league selector. The list shows the latest indexed capture
actually available before UTC midnight, not the current build seen through an old ranking.
The archive timestamps use UTC everywhere so the same capture can be compared on any device.
Use Current view for the ongoing UTC day; daily history only lists completed days.
The timestamp below the header is the actual UTC capture time, not an assumed end-of-day time. The last 45
available dates are listed separately for each league; an omitted date has no indexed capture.

Old index rows store ranks, equipment identities, skills and supports when available, not full
item rolls, gem levels or complete passive allocations. Full equipment and skills are shown
only when the public profile still matches the archived hero, league and update timestamp.
Historical tree rendering also requires a known saved build version. Live prices and the
current Builder are disabled in this view.

New captures also retain allowlisted public profile fields, including exact item
rolls, gem levels and all allocated passive/ascendancy node IDs. The archived
ranking includes everyone even if their full profile is absent or changed between
requests. The full-profile coverage counter is relative to rows with a public
build link. The indexer saves changed public profiles as it reads them and spends
up to 64 extra requests per league per run backfilling unchanged public builds.
A missing game version or unresolvable node never falls back to a live tree.
When the exact saved revision exists, its rendered tree data is preserved once
as a content-addressed asset. Earlier days are not filled from modern builds.

If a complete archived build had at most two occupied primary gear slots, the
Ladder may show the whole closest earlier archived build of the same hero instead.
It looks at up to four previous daily captures in that same league. The earlier
build must have at least five occupied primary slots. The selected date's rank
does not change. The card identifies the earlier build's UTC capture time and
can switch back to the original. Missing profiles or incomplete gear lists are
not treated as unequipped builds.
