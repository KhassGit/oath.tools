# Price check and item search

Hover a drop and press **Ctrl+D** to see its unit price, currency and comparable offers.

![Current price check with the lowest asking price, period change and listings](market-style-price-check.png)

[Project overview](../README.md)

## Check a price

1. With Broken Oath in the foreground, hover the item and press **Ctrl+D**. If you've changed the shortcut, use the capture key from **Settings → Shortcuts**.
2. Check the listed base or unique and compare **asking prices per unit**. Magic and rare items start on the same base with **Non-unique** selected. Exact unique searches keep Primal and non-Primal identities separate.
3. Select the rolls or lines marked **Implicit** that you care about to narrow the results. Clear a selection to remove that condition.

The price card shows the first sorted offer and its seller. Below it, choose **Lowest ask** or **Median** and a period. The start and end prices show how asking prices changed between observations. Use **Conversions** above the listings for currency equivalents. Stack prices are per unit.

Hover a seller's row to inspect its item, base, implicits, rolls and available tiers. Move onto the tooltip to scroll.

![Inspecting a player's item and rolled modifiers](listing-tooltip.png)

## When a price check doesn't open or match

- **Nothing opened:** Return to Broken Oath, hover the next item and press the capture key once. Press **Ctrl+Shift+D** to reopen a hidden Price Check window; that shortcut doesn't scan a new item. Check **Settings → Shortcuts** if your key was changed or is unavailable.
- **Broken Oath lost focus:** Price Check gives Windows a moment to return focus from the overlay before copying the item. If the warning remains, click the game, hover the item, then press your Price Check shortcut again. Price Check does not copy from another window.
- **The item wasn't recognized:** Check that its in-game description is in English. Hover and retry, or choose the base or exact unique manually. Select **Report a problem** to send the recognized base or unique and a short diagnostic privately, with no form. If oath.tools still cannot identify the item, it asks you to scan again instead of sending a blank report. It does not send the clipboard text or a screenshot. A checkmark means the server confirmed receipt. If confirmation does not arrive, retry the same scan; a retry uses the same report key.
- **No price appeared:** If you see **No matching listings in this snapshot**, check the league, filters, and currency. If the app says the API capped the snapshot, other listings may exist. Never treat any of these as a zero price or evidence of a sale.

If Steam updates the game while oath.tools is open, Price Check keeps recognizing known items but stops applying modifier filters from the old tables. Once Steam reports the update complete and the new tables pass validation, scan the item again to use the new ranges. You don't need to restart oath.tools. If the patch changes the table format or a range can't be verified, use the value shown on the item rather than assuming an old tier range still applies.

## Search from scratch

Press **Ctrl+Shift+F** or open **Item search** from Market or the tray. Filters and live listings appear side by side. Adding a stat group expands a compact price check in place. **Compact view** keeps the current filters. Compact Price Check hides when the game regains focus. Wide Search, Market and Ladder stay open until you close them. Switch back from the game using the oath.tools icon on the Windows taskbar. Its previews identify Item Search and the active Market or Ladder tab.

![Modifier filters and live listings in wide search](wide-search.png)

### Choose bases and equipment

Item type, base defences, search base and rarity appear together above Modifiers. Select **Non-unique** to include Normal, Magic and Rare listings together. The in-game Sales Board has no matching rarity option, so this condition applies in the overlay. Set the item level just below the scope filters. Leave **Any base** selected to compare every eligible base. **Energy Shield** includes hybrids, while **Exact defences** selects a pure or specific hybrid profile.

![Non-unique rarity filter](rarity-filter.png)

![Body armour with Energy Shield and a minimum item level](equipment-search.png)

Type in a dropdown to filter its choices. Base names include class and required attributes. For example, `helmet int/str` narrows the list to applicable helmets.

![Searching for helmets by class and attributes](base-search.png)

### Adding a modifier

Type in **Find modifier**, select a stat and edit its minimum, maximum or tier. A required (AND) group is created on the first pick. Use **Stat group** for optional, excluded or weighted conditions.

Open **Settler Wagon → Market → Buy** in Broken Oath, then click **Search in-game market (Beta)** in oath.tools. The button fills the name and modifier fields using native filter terms, such as `Life 60+, Level of all Skill Gems`. It clears the current Buy filters before filling the new query. It does not change saved searches. If all active filters can be translated and the filled fields can be verified, it can submit the search automatically.

If any conditions cannot be transferred, a warning appears below the button and the search is not submitted. Review the filled fields and submit in the game. If the Buy form cannot be verified or the Search button cannot be found, finish in the game or copy the exact filter text.

![Searching the modifier catalog in the packaged overlay](modifier-picker.png)

### Combine modifiers

Choose **Stat group** and an operator. AND requires every rule, NOT excludes matches and IF checks the range when a modifier is present. COUNT limits how many rules match. WEIGHTED SUM compares the combined weighted values against the group bounds. Leave either bound empty for an open-ended range.

![Count group with minimum and maximum bounds](count-group.png)

Search by modifier name or use a leading star for abbreviations, such as `*crt mult` for Critical Strike Multiplier. Use the arrow keys and Enter to select a result. Search for `% ES` to match the local increased Defences prefix on Energy Shield bases, including hybrids.

![Editing a group with a local Energy Shield modifier](modifier-search.png)

### Tiers and crafting space

Tiers are inclusive. **T2+** accepts T2, T1 and T0. The bracketed range belongs to the selected tier. Choosing a tier fills **Min** with its lower bound. You can edit it. Across eligible affix variants, the range spans their lowest and highest rolls. Tier and value must match the same affix.

![Selecting a tier with its roll range](tier-ranges.png)

Add **Empty Prefix**, **Empty Suffix** or **Empty Affix** to a group alongside rolled stats. The default minimum is one free slot. Set both bounds to zero to require no free slots of that kind.

![Empty Prefix as a stat group rule](empty-prefix.png)

### Two-roll modifiers

Min and Max filter average added damage. **Adds 8 to 14 Physical Damage** has an average of **11**. Both original values appear in the modifier name.

![Quick price check with base implicit and added damage](paired-rolls.png)

## Save and reopen a search

Click the star beside the item or manual search to save its filters. The title-bar star opens Favorites. Search by item name, base or modifier, or select a category. Opening an entry restores its filters and shows current listings.

![Finding a saved search by modifier and category](favorites.png)

## Settings and shortcuts

Assign shortcuts for item capture, opening the overlay, item search, Market and Ladder under **Settings → Shortcuts**. Click an action, then press Ctrl, Alt or Shift together with a letter, digit or function key.

![Shortcut and language settings](shortcuts.png)

### Riven modifiers

A red Riven affix appears with its roll and T0 badge in the scanned modifier list. For example, Bone Carapace on an Astral Robe can show **126% increased Energy Shield · T0**. Added damage to attacks keeps both endpoints and matches the attack modifier on jewellery and armour. Wrapped weapon rolls are supported too, such as **202% increased Physical Damage · T0** on Wyrm Fang. Select the modifier to search by its roll. In a stat group, select **T0** to require the Riven tier. The picker includes Riven affixes even when the current snapshot has no examples.

![Bone Carapace with the detected Riven roll](riven-pricecheck.png)

### Dwarven Runes

Hover the rune and press **Ctrl+D**. The title shows its rolled name. Select the implicit or individual affixes to narrow the listings. Selecting several requires the same listing to meet every selected minimum.

![Dwarven Rune with four recognized affixes](dwarven-rune.png)

### Comparing uniques in the stash

Hover the stash item and press **Ctrl+D**. The overlay ignores the equipped comparison cards. **Exact unique** prices the displayed **Primal** or **Non-Primal** variant separately. The item picker also labels the variants for manual searches.

![Exact Primal unique price check](primal-price-check.png)

Primal listings carry a **Primal** badge beside the asking price and in the item tooltip. Each badge uses the listed item's variant, including in searches across bases.

![Gloom March with its T1 cold attack damage filter selected](gloom-march.png)

Compact tooltips can show multiple red Riven rolls. Select either T0 row to filter by that modifier.

![Dusk Coat with two recognized T0 rolls](dusk-coat.png)

On hybrid equipment, a local Riven modifier can name both defences across two lines. Ash Hold shows **127% increased Evasion and Energy Shield** as one T0 filter.

![Ash Hold hybrid Riven modifier](ash-hold.png)

A tier reported by the game takes priority over an estimate. A **?** before a tier means oath.tools inferred it from the roll; don't treat it as a confirmed tier.

Ctrl+D fills **Item type** from the scanned base. To compare all idols, keep **Idol** and choose **Any base**. You can still change either filter.

![Item type prefilled for a scanned idol](idol-slot.png)

For consecutive checks, hover the next item and press your capture shortcut once. Price Check briefly hides while it asks the game to copy the hovered item. It doesn't queue extra scans if you press again while a check is active.
