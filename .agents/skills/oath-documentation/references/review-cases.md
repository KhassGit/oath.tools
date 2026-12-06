# Worked review cases

Examples for checking editorial decisions. Verify product wording and behavior against the target version before using them as current documentation.

## README: first price check

**Request:** Add Price Check to the project landing page for a player who has never installed it.

**Model:** “Download oath.tools for Windows. Open Broken Oath with English item descriptions, hover an item, and press **Ctrl+D** (the default shortcut). Compare asking prices for matching items.”

**Check:** The [README](../../../../README.md) already has a stable download and Quick start. Keep one path to a first result; link the item-search guide for filters and troubleshooting. No Python, scanner internals, or build instructions in this path.

## Player guide: market data is incomplete

**Request:** Explain what **Incomplete sample** in the Exchange HUD means.

**Model:** “The market only returned part of its listings, and this sample has no exchange quote. It does not mean nobody is selling the currency. Check Market again after it refreshes.”

**Check:** Compare the [HUD labels](../../../../desktop/personal/FarmCharts.vue) with the [state logic](../../../../desktop/personal/hudExchange.mjs). No promise that a quote will appear; no claim that a missing price is zero or an item sold. Keep the distinction without exposing implementation flags.

## Developer docs: reproduce contributor checks

**Request:** Help a Windows contributor run the project checks from a fresh checkout.

**Model:** Point to [Local checks](../../../../CONTRIBUTING.md#local-checks) for the supported tool versions. From the repository root in PowerShell, run:

```powershell
npm --prefix desktop ci --ignore-scripts
python -m pip install -r requirements-dev.txt
npm run check
```

**Check:** Compare the commands with the [Contributor workflow](../../../../.github/workflows/contributor-checks.yml). A zero exit code means those checks passed; it does not mean anyone launched the installer or pressed the hotkey in the live game. If the local game is absent, distinguish the conditional installed-game OCR checks from the normal suite.

## Release notes: recover after a missed request

**Request:** Turn a scanner handshake fix into a player-facing patch note.

**Model:** “If Price Check misses a request, the next check can work without restarting the app. Rapid presses no longer queue extra scans.”

**Check:** See the [1.4.247 source release notes](../../../../docs/release-notes-v1.4.247.md) and [scanner regression](../../../../tests/test_market_snapshot.py). This addresses a specific recovery case, not every possible reason a shortcut might fail. Do not claim a version is public or tested in-game without separate evidence.

## When not to use this skill

“Fix the hotkey so the window opens” is an implementation task, not a writing task. Use the skill later only if the change requires a guide, contributor note, or patch note.
