# Contributing to oath.tools

Bug reports, translations, documentation and code contributions are welcome. [Open an issue](https://github.com/KhassGit/oath.tools/issues) for a bug or suggestion. For code changes, fork the repository, create a branch, test the change and [open a pull request](https://github.com/KhassGit/oath.tools/pulls). For a UI change, include a screenshot in English and describe how you tested it.

## Where to make a change

| If you want to change | Start here |
| --- | --- |
| Which listings match a price check | [listingFilters.mjs](desktop/pricecheck/listingFilters.mjs) combines rarity, base, level, implicits and mod rolls. [statGroups.mjs](desktop/statGroups.mjs) evaluates AND, NOT and other groups. |
| Ctrl+D interactions and layout | [App.vue](desktop/App.vue) owns the current search and binds it to the controls. [priceCheck.css](desktop/pricecheck/priceCheck.css) contains its scoped styles. |
| Examples of expected search results | [listingFilters.test.mjs](desktop/tests/listingFilters.test.mjs) exercises the same filtering function used by the live overlay. |
| Market, Ladder or crafting guides | [Economy.vue](desktop/Economy.vue), [Ladder.vue](desktop/Ladder.vue), [CraftGuides.vue](desktop/CraftGuides.vue) |
| Interface translations | [locale.js](desktop/locale.js). Craft guide translations live alongside their recipe steps. |
| Clipboard item parsing, game data or in-game search | [scanner](scanner/). The scanner emits item and market updates through [service.py](scanner/service.py). |
| Windows shortcuts, tray or window behavior | [main.cjs](desktop/main.cjs). The renderer calls it through [preload.cjs](desktop/preload.cjs). |
| Player instructions | [docs](docs/) and the player guide links in the README |

## Contributing to the Wiki

Choose the entry a player would search for. Update its existing record when a patch changes the same item, skill or encounter. Keep its ID so links from Market and other Wiki pages still work.

- **Find the source record.** Search the English in-game name or item ID in [desktop/guides](desktop/guides/). Map encounters live in [mapActivities.json](desktop/guides/mapActivities.json). For generated entries, update the source or generator identified in the file. Follow a neighbouring record for category, translations and artwork.
- **Write for the player.** For an encounter, explain where to find it, what to do and what rewards to expect. For a recipe, give the inputs, cost and result. Link the relevant sigil, boss, item or Market page when it helps the reader act.
- **Show the evidence.** Cite the patch note, or give the game build, data file and record ID in the PR. A tooltip screenshot can establish its displayed bonus. For a drop-rate claim, give the roll conditions and denominator. Label player observations as observations.
- **Check the entry.** Supply English, Russian, Chinese and Korean in the order used by its neighbours. Use the game icon where available. Frame map activity photos at 544 × 272 and keep the tooltip readable. Open the entry from its category and from search, then follow its links. Run the renderer checks below for changes to app data.

### Triage new content at each game patch

Keep a content queue for each patch and hotfix. Start reading the game tables when the data signal arrives. Record an official patch note or reviewed in-game Guide entry separately; do not treat a data signal or a third-party summary as the missing text. Review the matching patch note and table changes together before editing the affected pages.

Use two matching official API archive folders documented in the review, or two complete game `Data` folders saved before and after the patch (add `--installed`). Pass the exact patch labels, including the hotfix where applicable. The command records file hashes; it does not authenticate folders or infer their build from their names. Use only folders with known build provenance.

```sh
node scripts/wiki-content-triage.mjs --before /path/to/old --after /path/to/new \
  --from 102 --to 103 --notes data/wiki-patch-feed-v1.json > wiki-content-review.json
```

Passive tree entries use the stable node ID, not the displayed name. Review the node page, map position and links when its description, effects or connections change. Ignore changes to internal fingerprints that do not alter any of that information.

- **Update** a page by its stable ID; add an entry if no page exists. Preserve links and note meaningful removals in history.
- **Research** mechanics, skills, supports, encounters, bosses, locations and item types using exact linked records. For new bosses and zones, check access, encounter behavior, drops and proper icons; public tables may lack the necessary detail. The checklist also calls out note-only subjects and missing tables.
- **Make a new section** only if the new category does not fit an existing one. Check index navigation and search, patch-note links and links to related terms, then review translations and evidence in a PR.
- **Keep provenance separate.** A missing/mismatched note leaves a data-only queue, a missing baseline is not proof of an addition, and a change to a mechanic table is not proof of a combat formula. Do not copy raw installed files or unreviewed content into public artifacts.

### Version history

Keep the article body accurate for the current game. When a patch changes a mechanic, include a **Version history** row in the article contribution and its source in the PR. Use the Broken Oath patch or build from the evidence. Keep spelling fixes, translations and changes to oath.tools in the Git diff.

| Version | Changes |
| --- | --- |
| *Game patch or build* | *What changed for the player, with the old and new values when known. Link the patch note or identify the relevant game-data record.* |

Put the newest version first. Group changes from the same patch in one row and keep older rows when updating the article. Give a separately identified hotfix its own row. If only the current value is documented, update the body and state which build you checked in the PR. Add a dated history row once the patch that introduced the change can be identified.

For an in-app entry whose renderer has no history section yet, include the table in the PR description so reviewers can verify and preserve the evidence. Markdown guides can carry the table directly under **Version history**.

## First pull request

1. Fork the project on GitHub, clone your fork, and create a branch with `git switch -c my-change`.
2. Make one focused change. For example, a translation correction can be made in the GitHub file editor or locally. Describe how to see the correction in the application.
3. For code changes, run the checks below from the repository root. The renderer build and Python checks can run without installing Broken Oath.
4. Commit and push your branch with `git push -u origin my-change`. Open a pull request against `KhassGit/oath.tools:main`. A maintainer reviews the change and handles merging and releases.

## Local checks

With Node.js 22.13+ (22.x) or Node.js 24+ and Python 3.14 on Windows, run from the repository root:

```powershell
npm --prefix desktop ci --ignore-scripts
python -m pip install -r requirements-dev.txt
npm run check
```

A successful run ends with exit code 0. It covers formatting, lint, the renderer build, Node tests, and Python checks including clipboard replay and HUD quotes. The standard checks do not need API credentials. The installed-game OCR checks run only when the local game catalog is available and require the scanner dependencies. Run `python tests/test_ocr_word_boundaries.py` separately on a configured Windows machine when working on OCR.

For a filter change, run `npm run test:watch` in `desktop/` with a reproducing listing.

### Preserve Price Check across game patches

Keep the original game exports in `scripts/fixtures`; add new exports instead of replacing old ones. Run `python scripts/check_game_exports.py` and `python tests/test_item_identity.py`. They exercise old exports, a renamed item with a stable ID, an incompatible installed catalog and a synthetic change in clipboard layout. Keep captured exports distinct from generated cases.

The scanner packages a read-only item identity catalog. It remembers validated installed names on the device so a renamed item can still be resolved after an update. Do not copy old modifier positions or tier ranges into the active catalog, or merge identities by name alone. An unfamiliar layout with a proven identity should start with identity-only pricing. Ambiguous identities should remain unresolved, and ordinary, Emberforged and Primal prices must not be mixed.

### Verify the Windows workflow

| Changed behavior | Check before review |
| --- | --- |
| Item identity or modifier matching | Run the clipboard replay and filter regression. Keep real game exports distinct from generated cases. |
| Price Check shortcuts or window behavior | In a packaged Windows build, hover an item in Broken Oath and try the capture key, repeated presses, focus changes, and an unreadable item. Report what actually opened and whether another scan worked. |
| Transfer to the game's market | In the packaged Windows build, check that OCR locates the Buy form and that unsupported filters do not trigger submission. |

State which checks actually ran. A successful replay or package build is not a live check in Broken Oath.

### Verify Ladder archives

Run `python -m unittest discover -s tests -p test_ladder_history.py` and `python -m unittest discover -s tests -p test_ladder_profile_archive.py` from the repository root. Start in [the history collector](scripts/ladder_history.py) for snapshot selection and [the profile archive](scripts/ladder_profile_archive.py) for saved builds. A daily row can remain valid without a complete profile. Check league, hero ID, and revision before reusing saved equipment or a tree; never fill a missing archived build from the live profile.

## Build from source

On Windows x64, use PowerShell and the tool versions under [Local checks](#local-checks):

```powershell
python -m venv build-env
.\build-env\Scripts\python.exe -m pip install -r scanner/requirements-build.txt
.\scripts\build.ps1 -Python (Resolve-Path .\build-env\Scripts\python.exe)
```

Builds produce a Windows installer and portable ZIP under `release`. The build script verifies the Electron download checksum and accepts an existing archive via `-ElectronZip`.

Run `python scripts/check_windows_release.py release --version <expected-version>` before staging a Windows release. The same read-only check runs in Windows CI: it verifies both package checksums, updater metadata, blockmap structure and size, and the portable manifest version. It does not launch the installer or replace packaged UI and public updater checks.

### Preserve the verified Windows release commit

After the Windows package and Contributor checks pass on the same release-branch commit, use **Create a merge commit**. Do not squash or rebase a release PR: the publisher requires the exact tested commit to be an ancestor of `main`.

If a release PR was squashed, keep the ancestry check in place. Restore the tested commit through a separately reviewed merge PR without changing the existing package inputs or rewriting `main`. Once the ancestry is restored and both exact checks are verified, run the standard publisher on `main`.

## Player documentation

Document new controls, examples and English screenshots in the corresponding player guide under `docs/`. Keep the main README focused on installation, quick start and guide navigation.

## Optional Codex skills

The standard Git and npm workflow above works for everyone. For documentation changes, this repository includes the [oath-documentation skill](.agents/skills/oath-documentation/SKILL.md) with audience-specific guidance and review examples.

If you use Codex, these skills from the OpenAI catalog cover other contributor tasks:

| Task | Skill |
| --- | --- |
| Review feedback on the current pull request and work through selected comments | [gh-address-comments](https://github.com/openai/skills/tree/main/skills/.curated/gh-address-comments) |
| Diagnose a failing GitHub Actions check from its logs | [gh-fix-ci](https://github.com/openai/skills/tree/main/skills/.curated/gh-fix-ci) |
| Inspect and exercise the Electron UI interactively during a layout or interaction change | [playwright-interactive](https://github.com/openai/skills/tree/main/skills/.curated/playwright-interactive) |

In Codex, ask the skill installer for the named skill. The repository's pull-request checks use the same commands that contributors run locally.

### Price Check and crafting code

The clipboard price-check path lives in `scanner/clipboard_item.py`. Run `python scripts/check_clipboard_items.py` with the game catalog installed. The fixture is a real English export. Catalog-wide cases generate headers to check identity resolution. For live QA, hover an item and press Ctrl+D, then try changing focus, locked clipboard access, an unsupported export, and a previous item still in the clipboard. An unrecognised export must still open manual item selection. Only after an eligible failed copy, local OCR may read a bounded crop of the original hovered game tooltip for the report. Verify that focus loss or a change in cursor position prevents the capture, a valid export does not capture an image, and no report sends the crop or clipboard text.

Start in `desktop/pricecheck/scanEvents.js` for scanner messages, `scanResult.mjs` for roll conversion, `usePriceSearch.js` for active search state, `desktop/pricecheck/useItemScope.js` for base filters, `useOfferPrices.js` for prices, `useSavedSearches.js` for favorites and `boardQuery.mjs` for the in-game search string. The saved-search panel owns its markup and styles. App.vue connects those workflows to the desktop window.

For crafting guides, edit the category records in `desktop/guides/`. The catalog handles search and navigation data. GuideArticle renders a recipe. Add coverage for search changes in `desktop/tests/`. Keep component, state and pure calculation boundaries explicit when extending a feature. See [the repository rules](AGENTS.md) for review expectations.

### Price-check components

| To change | Open |
| --- | --- |
| Item artwork, identity and header actions | `desktop/pricecheck/ItemCard.vue` |
| Best offer, seller, history and currency statistics | `desktop/pricecheck/PriceSummary.vue` |
| Scanned modifiers, implicit checkboxes and roll inputs | `desktop/pricecheck/ItemModifiers.vue` |
| Group editor, modifier picker options and tier ranges | `desktop/pricecheck/StatGroupEditor.vue` |
| Listing rows, currency selector and listing tooltip | `desktop/pricecheck/ListingResults.vue` |

Each component has a matching CSS file. App.vue connects the panels to the current item, saved searches and Electron events. Changes to the meaning of a condition belong in the matching functions covered by the Node tests. See [price-check verification](desktop/pricecheck/AGENTS.md) for the UI scenarios.

### Running UI tests during play

Use `--tooltip-file=<path>` for screenshot replay, or `--test-windows` for UI tests without replay. Both modes open compact, wide and market windows at the right edge of the rightmost monitor without taking keyboard focus. Use a separate `--user-data-dir` for each concurrent suite. Drive the test renderer through its automation port. Live game-input checks are a separate, explicitly interactive test.

### Reproduce a reported scan

For a new official build, run `python scripts/pricecheck_catalog_diff.py OLD_BUILD NEW_BUILD` using the previous accepted official build and the newly published one, not the API's historical reference build. The watcher adds this catalog diff to its issue. It does not certify clipboard grammar. Replay real exports, confirm the exact base or variant, and verify that the same league's coherent market snapshot returns the expected offers (including a deliberate zero-offer case). A same-build hotfix must be checked against its previously saved table hashes.

Clipboard reports identify the expected item or modifier, detected base and matched rolls. Reproduce parser issues with an item export and compare each modifier section against the emitted item.

To replay the image on Windows, run the packaged application with `--tooltip-file="C:\path\to\tooltip.png"`. Add a regression to `scripts/check_comparison_cards.py` for the expected base, unique or modifier. If the crop omits the header or a second equipped card affected the result, ask for a wider crop before changing matching rules.

## Reviewing a Broken Oath update

From the repository root, run `python scripts/check_game_patch.py "C:/path/to/BrokenOath/Data"`. The report lists added, changed and removed input tables and the affected features. A difference returns exit code 1. Compare the new game data with the bundled Wiki, drop sources, crafting recipes, prices and ladder calculations. Check renamed identifiers and links as well as added and removed entries. Run `python scripts/refresh_game_data.py "C:/path/to/BrokenOath/Data"` to rebuild bundled Wiki and crafting records using the same importer as the desktop client. Review any new operation, eligibility rule or formula in the simulator, and verify representative pages in the packaged app. Once the affected data has been reviewed and updated, rerun with `--record-inputs` and commit the new baseline with the reviewed changes. It pins the exact tables and shipped runtime together; additions, deletions, or byte changes fail the default check. Input acceptance does not verify formulas. Only a separate evidence-backed review can add that exact input digest to `desktop/guides/wikiReviewed.json`; an empty list leaves estimates marked unverified.

For a critical update, prefix the GitHub release title with [critical]. Keep that prefix on superseding releases while the critical rollout is required. Clients continue polling Latest when a previous update is ready.
