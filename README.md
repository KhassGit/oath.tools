# oath.tools

**A free, open-source Windows companion for Broken Oath.** Check asking prices without leaving the game, track what you earn in Rifts, and look up items, builds and game mechanics.

[![Download for Windows x64](docs/showcase/download-windows.svg)](https://github.com/KhassGit/oath.tools/releases/latest/download/oath.tools-Setup.exe)
[![Read the latest release notes](docs/showcase/latest-release.svg)](https://github.com/KhassGit/oath.tools/releases/latest)

Windows 10/11 x64 · [All releases](https://github.com/KhassGit/oath.tools/releases) · [Report a bug](https://github.com/KhassGit/oath.tools/issues)

![oath.tools in English: Price Check, Market, Wiki, Ladder, crafting and Rift history](docs/showcase/oath-tools-english-interface-deck.png)

## Quick start

1. **Install oath.tools and open Broken Oath.** Use English item descriptions for price checks. Click the tray icon to open Home. The top navigation reaches the same sections, through a menu in narrower windows.
2. **Press Ctrl+D while hovering an item.** Compare current asking prices; select the rolls you care about to narrow the results. On a Truesworn rare, Price Check starts with relevant top-tier rolls; you can always select other rolls manually.
3. **Press Ctrl+Shift+H for the Farm HUD.** It passes clicks through. Hold the middle mouse button to move it.
4. **Pick your league** next to the app name. Market, price check and the public Ladder follow the selected league where available.

**Ctrl+Shift+F** opens a new item search, **Ctrl+Shift+D** reopens the price check, and **Esc** hides it. You can change hotkeys in **Settings → Shortcuts**. To update the app, open the settings gear and choose **Check for updates**. The latest release page also lists checksums and other available files.

## Price check and Market

- **Compare like-for-like listings.** Group modifiers, set tiers or ranges, and filter by currency. Core Touched and Gnome Made bases stay separate from ordinary bases. Inspect unit prices and sellers, or chart the lowest ask and median over 24 hours, 7 days or 30 days.
- **Fill the game's search filters.** Open **Settler Wagon → Market → Buy**, then click **Search in-game market (Beta)**. The button fills supported filters and submits only after all active filters are transferred and verified. For a partial fill, review the warnings and submit in the game.
- **Know what an empty result means.** A known item can stay visible with no price. Market distinguishes unavailable offer data from a loaded snapshot with no matching offers. If the scanner is unavailable, Market can use the selected league's saved snapshot, labelled with its league, timestamp and source. An unavailable count is not displayed as zero.

Prices are **asking prices**, not completed sales. A capped snapshot is a sample, not the entire market. [Price check guide](docs/item-search.md) · [Market and currencies](docs/market.md) · [Price check screenshot](docs/market-style-price-check.png)

## Farm HUD and Rift history

- **See your pickups and estimated value per hour.** Choose the currencies to show. The HUD reconciles your own drops in co-op; confirmed trade sales stay separate from Rift income.
- **Review a run.** Compare maps, duration, pickups, loot value and, when recorded, Atlas choices, Sigils, Core and the game's Guardian DPS. Click a pickup's map name to open the corresponding visit. Unpriced drops stay visible.
- **Keep leagues separate.** Alpha Online v1 and v2 have separate personal histories. Visits without a verified league stay separate. SSF and private-league estimates identify the public Trade league used as a price reference, when one is used.

[Farm HUD](docs/farm-hud.png) · [Rift history](docs/rift-history.png) · [Personal stats](docs/personal-stats.png)

## Wiki and crafting

- **Look up the game.** Search item bases and their implicits, unique rolls and drop sources, gems, passives, keystones, runes and encounters. Follow a unique to Market or a skill to Ladder builds. Item sources distinguish catalog weight and location multipliers from actual drop chance.
- **Read Patch Notes.** Broken Oath Patch 102 and Hotfix 1 have separate pages. Named terms open their own articles, including **The Cogfall Yards** and **Riven Atlas**. File-only findings are labelled separately from the in-game notes.
- **Plan a craft.** Browse Forge and Cube recipes or try supported operations without spending materials. Look up flask modifier pools, test a base or inspect a recipe's output. Reference-only recipes are not simulated.

The bundled Wiki and passive snapshot work without Steam or an internet connection. Where supported, the app reads installed tables and refreshes public passive data. A current catalog does not verify drop or combat formulas. [Wiki home](docs/wiki-home.png) · [Base comparison](docs/wiki-base-comparison.png) · [Crafting guide](docs/idol-crafting.md)

<details>
<summary>See Patch Notes in the app</summary>

![The Patch Notes section with a linked Patch 102 article](docs/showcase/wiki-patch-notes.png)

</details>

## Ladder and Favorites

- **Read the right league.** Open current Alpha Online v2 rankings or browse archived v1 builds. Sort by overall or class rank, or by Rupture level and tier. Filter by class, gems, supports, equipment and minimum build stats. Leagues that do not publish names can be searched by public character ID.
- **Inspect a build.** Open its equipment, idols, passive tree and skills. Estimated gear values use asking prices; **Sim DPS** and **EHP** are estimates. Measured Guardian DPS is shown separately, and Sim DPS shows the source revision when recorded.
- **Pick up where you left off.** Save Wiki articles, Market items, builds and item searches with their filters in Favorites. Use **Copy build link** to share a Ladder profile.

[Ladder guide](docs/ladder.md) · [Build search](docs/ladder-search.png) · [Equipment layout](docs/ladder-loadout.png)

## Compatibility and privacy

- **Windows 10/11 x64.** The app discovers game data in Steam libraries. For custom paths, set `BROKEN_OATH_ITEMS` to the game's `BrokenOath/Data/Items` folder, or `BROKEN_OATH_SAVED` to the folder containing `Logs` and `SaveGames`, then restart oath.tools.
- **Clipboard.** Ctrl+D asks the foreground game to copy the hovered item. It replaces the clipboard with the game's item text and reads only a fresh game-owned copy. If it cannot identify the item, hover and retry or choose the base manually.
- **Telemetry.** The first-run prompt explains what is shared and lets you choose **Continue without telemetry**. You can also switch it off in Settings. When enabled, reports can include app and scan activity, unrecognized item text, Steam display name, character and farm data, and HUD diagnostics.

For a bad price check, use **Report a scan issue** or [open an issue](https://github.com/KhassGit/oath.tools/issues). A screenshot of the in-game tooltip next to the app result helps identify a misread.

## Contribute and credits

See the [contributor guide](CONTRIBUTING.md) to submit fixes, translations, recipes or documentation, and [Wiki contribution notes](CONTRIBUTING.md#contributing-to-the-wiki) to document a game patch.

All original application code, UI adaptations, documentation and packaging were generated by OpenAI Codex at KhassGit's direction. The project uses components from Awakened PoE Trade. Game artwork belongs to its respective owners.

oath.tools code is available under the [MIT License](LICENSE). Third-party code, fonts, game artwork and data retain their respective licenses and ownership. See [sources and credits](SOURCES.md).
