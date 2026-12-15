# oath.tools

**A free, open-source Windows companion for Broken Oath.** Check asking prices without leaving the game, track what you earn in Rifts, and look up items, builds and game mechanics.

[![Download for Windows x64](docs/showcase/download-windows.svg)](https://github.com/KhassGit/oath.tools/releases/latest/download/oath.tools-Setup.exe)
[![Read the latest release notes](docs/showcase/latest-release.svg)](https://github.com/KhassGit/oath.tools/releases/latest)

Windows 10/11 x64 · [All releases](https://github.com/KhassGit/oath.tools/releases) · [Report a bug](https://github.com/KhassGit/oath.tools/issues)

## Quick start

1. Download and run the Windows installer above, then open Broken Oath. Price Check uses English item descriptions.
2. Hover an item in the game and press **Ctrl+D** (the default shortcut).
3. Compare the asking price per unit with similar listings. Click the oath.tools tray icon to open Home and choose your league next to the app name if the results aren't for your league.

[Price Check troubleshooting](docs/item-search.md#when-a-price-check-doesnt-open-or-match) · [Market and currencies](docs/market.md) · [Ladder and saved builds](docs/ladder.md)

Use **Settings → Shortcuts** to change the key. Use **Check for updates** in Settings to get the latest version.

![oath.tools in English: Price Check, Market, Wiki, Ladder, crafting and Rift history](docs/showcase/oath-tools-english-interface-deck.png)

## Price check and Market

- **Compare like-for-like listings.** Group modifiers, set tiers or ranges, and filter by currency. Selecting an exact tier fills its known roll range. Core Touched and Gnome Made bases stay separate from ordinary bases. Inspect unit prices and sellers, or chart the lowest ask and median over 24 hours, 7 days or 30 days. Exact unique charts keep standard and Emberforged asking prices separate.
- **See whether a scan report was received.** The bug button shows progress and the result, including when a fresh scan or retry is needed.
- **Recover from a brief focus switch.** Price Check waits for the game after hiding the overlay and shows how to retry if focus does not return.
- **Keep item modifiers separate from comparisons.** Price Check ignores recognized `IF EQUIPPED` comparison text after a rare item's modifiers. Recognized local Armour, Evasion, and Energy Shield rolls stay with the item's modifiers. Unfamiliar layouts still withhold automatic modifier filters rather than guessing.
- **Read detailed unique exports.** Price Check keeps item level and modifier rolls when a unique has a separate requirements section.
- **Read recently missing listings.** Market and Price Check show when a listing was posted, when that time is known, separately from the first snapshot it was missing from. A missing listing is not a confirmed sale.
- **Search inside the game.** [Send supported filters to the in-game market](docs/item-search.md#adding-a-modifier). Review anything the overlay couldn't transfer before submitting.

Prices are **asking prices**, not completed sales. An exact search can show no recorded prices in the selected quote currency even when the item has other listings. A capped snapshot is a sample, not the entire market. Market keeps the complete snapshot if a capped or unknown copy arrives for the same observation. This also applies when loading overlapping daily and hourly price history. [Price check guide](docs/item-search.md) · [Market and currencies](docs/market.md) · [Price check screenshot](docs/market-style-price-check.png)

## Farm HUD and Rift history

- **See your pickups and estimated value per hour.** Press **Ctrl+Shift+H** to toggle the Farm HUD. Choose the currencies to show. The HUD reconciles your own drops in co-op; confirmed trade sales stay separate from Rift income.
- **Review a run.** Compare maps, duration, pickups, loot value and, when recorded, Atlas choices, Sigils, Core and the game's Guardian DPS. Click a pickup's map name to open the corresponding visit. Unpriced drops stay visible.
- **Keep leagues separate.** Alpha Online v1 and v2 have separate personal histories. Visits without a verified league stay separate. SSF and private-league estimates identify the public Trade league used as a price reference, when one is used.

[Understand HUD exchange prices](docs/market.md#read-the-exchange-hud) · [Rift history](docs/rift-history.png) · [Personal stats](docs/personal-stats.png)

## Wiki and crafting

- **Look up the game.** Search item bases and their implicits, unique rolls and drop sources, gems, passives, keystones, runes and encounters. Follow a unique to Market or a skill to Ladder builds. The **How to obtain** section separates eligibility, verified odds, and the applicable kill or reward roll. Pool weight and location multipliers are not drop chances.
- **Compare Core reward modes.** The Core calculator keeps special rewards in their named modes and labels where its estimate differs from the public game tables.
- **Look up boss changes.** The Pinnacle and Gate guides link to Patch 111 for the Pinnacle life ratio, boss-add life caps and the conditional Last Stand hint on Gate cards. The Riven Lord guide links to Patch 114 for the two-minute enrage and the Torment progress bar.
- **See what changed in Broken Oath.** In-app **Patch Notes** links to affected skills, locations, and mechanics, including Aftershock, Shock, Spark skills, warcries, and banners. Patch 115 covers stacking Bleeding, Physical damage reduction penetration, class balance, new red items and the online reset. The permanent Bleeding and Physical damage pages explain those mechanics and link back to Patch 115. Six offline support cards, including Maim and Barbed Shots, match the Patch 115 descriptions. The combat source tables use the same support descriptions as the linked cards. Patch 114 covers ailment scaling, Life and Rupture rewards. Patch 113 covers class balance, Homeward projectile returns, and changes to bosses, defence, loot, and crafting. Patch 112 covers changes to defence and bosses, gold and loot, the Oathkin bow support, and Affliction compatibility with Unholy Void. Patch 111 covers the online reset and Tormented Oathbreak after Riven Tier 100. Findings from game data are shown separately from the editorial notes. Patch 110 explains the new number scale (about 50× on screen, not a buff), the Armour and Vowbinding fixes, and what the Training Post now counts. Earlier patch notes can load their matching archive after the latest feed moves on. Homeward and Oathkin have offline Support Gem cards. Skill pages group available before-and-after values by patch, including the offline build 113 → 114 and 114 → 115 comparisons. The offline Orbit card describes the build 114 cast rule; installed support data still takes precedence. Renamed gems and items remain searchable by either name.
- **Plan a craft.** Browse Forge and Cube recipes or try supported operations without spending materials. Look up flask modifier pools, test a base or inspect a recipe's output. Reference-only recipes are not simulated. In the sandbox, Idol Mending does not lower tiers and shows no numerical odds until they are verified. Deep Quench keeps existing Riven-tier rolls.

The bundled Wiki works without Steam or an internet connection. Its offline passive cards, stat sources and tree map use the official Patch 114 snapshot. The five Golem descriptions and Rending Slam also reflect Patch 114. Where supported, the app reads installed tables and refreshes public passive data. A current catalog does not verify drop or combat formulas. [Wiki home](docs/wiki-home.png) · [Base comparison](docs/wiki-base-comparison.png) · [Crafting guide](docs/idol-crafting.md)

<details>
<summary>See Patch Notes in the app</summary>

![The Patch Notes section with a linked Patch 102 article](docs/showcase/wiki-patch-notes.png)

</details>

**After a game update:** if modifier data is still updating, in-game Market can be filled by item name without old modifier filters. If Ctrl+D fails, use **Report a problem** or **Copy diagnostics**. Neither includes the original clipboard text.

## Ladder and Favorites

- **Compare Torment clears.** A sortable **Torment** column appears when the selected ranking contains a recorded clear. It does not change Rupture progress or the default ladder order.

- **Compare current builds and recorded damage.** Latest takes Guardian DPS from current standings. Cached gear and simulation data are used only when the published build path still matches. Equipment filters label matches based on saved gear. Saved snapshots retain their own values. Wayback labels the Patch 110 Sim DPS scale change so older and newer numbers are not read as a balance change.
- **Read the right league.** Choose **Latest** for current rankings or a saved UTC date in **Wayback**. The AM3 archive uses the actual league close and can fall back to a verified pre-close capture if the newest archive is unavailable. Sort by overall or class rank, or by Rupture level and tier. Filter by class, gems, supports, equipment and minimum build stats. Known supports match across spelling case, and support or keystone exclusions require saved data. The class percentages reflect the characters that match your filters. Leagues that do not publish names can be searched by public character ID.
- **Inspect a build.** Open its equipment, idols, passive tree and skills. Estimated gear values use same-league asking prices and keep confirmed standard and Emberforged uniques separate. Wayback values use gear from the selected archived row, not the hero’s current profile. **Sim DPS** and **EHP** are estimates. Measured Guardian DPS is shown separately, and Sim DPS shows the source revision when recorded. Under **Damage by skill · profile snapshot**, compare each skill’s share of recorded damage. Hover over the amount for its full value. When the build and simulation match, the detail page also shows the simulated damage mix by skill. The match label checks the opened profile, including when you switch to an earlier saved build.
- **Find builds by any known skill.** Use **All skills** to include secondary skills and known matches without indexed gear. Click a league record to open its leader in the current or selected historical view.
- **Pick up where you left off.** Save Wiki articles, Market items, builds and item searches with their filters in Favorites. Use **Copy build link** to share a Ladder profile.

[Ladder guide](docs/ladder.md) · [Build search](docs/ladder-search.png) · [Equipment layout](docs/ladder-loadout.png)

## Compatibility and privacy

- **Windows 10/11 x64.** The app discovers game data in Steam libraries. For custom paths, set `BROKEN_OATH_ITEMS` to the game's `BrokenOath/Data/Items` folder, or `BROKEN_OATH_SAVED` to the folder containing `Logs` and `SaveGames`, then restart oath.tools.
- **Clipboard.** Ctrl+D asks the foreground game to copy the hovered item. It replaces the clipboard with the game's item text and reads only a fresh game-owned copy. It gives the game a short window to finish copying or for a busy clipboard to become available. If the scanner stops unexpectedly, the overlay tries to restart it once without repeating the previous scan. Settings explains why Ctrl+C and F12 cannot be used for Price Check. If it cannot identify the item, hover and retry or choose the base manually.
- **Optional data sharing.** Choose whether to share data in the installer, or change **Share data to help improve the app** in Settings. Silent updates keep your existing choice. With sharing off, automatic reports are not sent.
- **What reports can contain.** A random installation ID, app version and league, feature usage and scan outcomes, the game character’s name, class and build, farming history, update status, and HUD diagnostics. The app does not read or report your Steam display name for this purpose. Automatic scan failure reports omit the raw clipboard item text.

Use **Report a problem** to send the recognized item and scan failure to the private report inbox without typing. If the item could not be identified, hover it and scan again. For other bugs, [open an issue](https://github.com/KhassGit/oath.tools/issues).

## Contribute and credits

See the [contributor guide](CONTRIBUTING.md) to submit fixes, translations, recipes or documentation, and [Wiki contribution notes](CONTRIBUTING.md#contributing-to-the-wiki) to document a game patch.

All original application code, UI adaptations, documentation and packaging were generated by OpenAI Codex at KhassGit's direction. The project uses components from Awakened PoE Trade. Game artwork belongs to its respective owners.

oath.tools code is available under the [MIT License](LICENSE). Third-party code, fonts, game artwork and data retain their respective licenses and ownership. See [sources and credits](SOURCES.md).

[Download verification details](docs/download-verification.md)
