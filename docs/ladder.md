# Ladder and build valuations

[Project overview](../README.md)

Open **Ladder**, choose a league, and select a hero to inspect their equipment, linked skills, passives, and ascendancy. In **Latest**, **Open in Builder** opens the character planner when the build is available. From a unique item's market listings, choose **Who wears it** to see matching heroes and their main skills.

If the live rankings are unavailable, **Latest** shows the last saved ranking for the selected league and labels it below the ranking timestamp.

![Ladder character with item and build valuations](ladder-character-profile.png)

## Equipment valuation

Gear estimates use the median asking price of listings denominated in Gloomsilver or Rivenstone. Uniques match by base and exact variant. Other items require the same base, rarity and affix IDs, with at most one tier of difference where known. Individual rolls, socketed runes and crafting costs are not priced separately. The total includes priced pieces only. Coverage and comparable listing counts show how much evidence is available.

Expand any equipment slot to see up to twelve comparable listings, including partial matches. Open an offer to compare the hero’s rolled modifier (left) with the listing’s roll (right). Offers are ranked by variant, shared affixes and similar tiers. Prices retain the seller’s original currency. The profile shows a strict subtotal and a second total including estimates. Each remaining piece uses the median of all equally close priced offers on its base and rarity. Base-only comparisons are labelled separately. Pieces without a convertible offer remain unpriced. If a unique lacks a strict live price, a dated median for the same unique variant from the last 30 UTC days takes priority over partial comparisons. Historical estimates count only toward the inclusive total. Right-click the tray icon and choose **Ladder** to open the rankings directly.

![Comparing a ladder item with partially matching offers](gear-comparables.png)

## Rankings and skills

Use **All skills** to find every ranked hero with a known matching skill, even when it is not their main DPS skill or their equipment has not been indexed. **Main DPS skills** only matches the main skill selected by Builder, or the game-reported main skill when no estimate is available.

Click a highlighted value in the league summary to open that leader's profile. In Wayback, it opens the profile from the selected UTC capture.

**Sim DPS** is a Builder estimate for the shown skill and Rupture level, not measured combat damage. The headline estimates the first supported skill in recent-damage order, not necessarily the highest simulated DPS. The game-reported main skill is the fallback candidate. **Guardian DPS** uses recorded fights when available. A dash means no value was available. Click **Sim DPS** to rank the full filtered ladder. Character skill cards show gem levels, linked supports and triggered skills with Builder artwork and names.

When the calculation matches the displayed build and Rupture level, **Simulated DPS by skill** shows a separate set of bars. Each bar is scaled to the strongest simulated skill shown. Its colored segments show that skill’s damage mix after conversion, including supported damage over time. The labels below the bar give the percentages. A gray bar means the simulator provided DPS but could not give a complete breakdown. The comparison still appears when at least two skills have estimates but none have a breakdown. These estimates are separate, not a combined DPS total. **Damage by skill · profile snapshot** remains separate: it shows each skill’s share of the saved profile damage, with the original amount alongside. Hover over the amount for its full value. Older damage carries less weight after each cast, so this is not a fixed time window or measured DPS. Hover or focus **profile snapshot** for a reminder. Older snapshots remain unchanged.

![Character skills and linked supports](ladder-skills.png)

![Ladder meta and filters](ladder-meta.png)

The character table estimates gear in Rivenstones using the latest available snapshot median. When a unique’s forge variant is known, only quotes for that variant count. Older gear records without a forge flag can show a comparable with an unknown-variant warning, not an exact match. The fraction counts priced items out of all equipped items, including repeated slots. Unpriced items are omitted. Open a character to compare individual rolls.

![Gear estimates and coverage in the Ladder table](ladder-values.png)

Click **Gear value** for the most expensive builds across every page of the filtered ladder. Click again for ascending order. Characters without a priced item stay at the end. The shared ladder index includes equipment keys for immediate ranking.

![Full ladder sorted by gear value](ladder-value-sort.png)

**Torment** appears only when the ranking contains a recorded Torment clear. It shows the published level separately from Rupture and Riven Tier. Sort it to compare levels; the game rank and Rupture sorting are unchanged. No Torment clear time is inferred from older timing fields.

## Wayback

Use the **Archive** group in the league picker for completed Alpha Online v1 and v2 Trade seasons. Each opens on its last saved capture even if the game no longer lists that league.

1. In Ladder, choose a UTC capture under **Wayback**. Your search, class, build filters, and sort stay in place when you switch the capture. Use **Latest** to return to the current rankings.
2. Open a character. If this league has saved dates, use **Profile snapshot** to pick another capture without leaving the same character. If the character wasn't in that capture, the profile stays open and tells you why it couldn't switch.
3. Compare what the capture actually saved. Older captures may show rank, item bases, and skills without exact rolls or a passive tree. Missing information is not filled from the live build. When same-league quotes are available, **Current value from comparables** separately shows an asking-price estimate and the quote timestamp. It is not the price at the time of the capture. Use **Latest** to open the current build in Builder.

Every date is shown in UTC. The daily list picks the last available capture for each completed UTC day, up to 45 days shown per league. It doesn't create entries for days without a capture, and the displayed time is the actual capture time.

If a complete capture has almost no equipment, Ladder can show an earlier, better-equipped capture of the same hero in the same league. Look for **Earlier build** and its timestamp. The rank still belongs to the selected date. Choose **Show original capture** to see that date's gear as saved. An incomplete gear record isn't treated as proof the hero was unequipped.
