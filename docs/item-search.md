# Price check and item search

Hover a drop and press **Ctrl+D** to see its unit price, currency and comparable offers.

![Current price check with the lowest asking price, period change and listings](market-style-price-check.png)

[Project overview](../README.md)

## Check a price

Hover an item in Broken Oath and press **Ctrl+D**. Magic and rare items start on the same base with **Non-unique** selected, including Normal, Magic and Rare listings. Exact unique matches the unique ID across bases. Primal variants retain their own IDs. Listing counts reflect the available API snapshot. Select rolled modifiers to narrow the offers. Base implicits appear first in the modifier list with an Implicit label. Select an implicit to require that line on the listing base. Clear it to remove this condition.

The price card shows the first sorted offer and its seller. Below it, choose **Lowest ask** or **Median** and a period. The start and end prices show how asking prices changed between observations. Use **Conversions** above the listings for currency equivalents. Stack prices are per unit.

Hover a seller's row to inspect its item, base, implicits, rolls and available tiers. Move onto the tooltip to scroll.

![Inspecting a player's item and rolled modifiers](listing-tooltip.png)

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

Open **Settler Wagon → Market → Buy** in Broken Oath, then click **Search in-game market (Beta)** in oath.tools. The button fills the name and modifier fields using native filter terms, such as `Life 60+, Level of all Skill Gems`. It leaves the game's filter chips untouched. If all active filters can be translated and the filled fields can be verified, it can submit the search automatically.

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

Compact tier badges take priority over estimates. On Ash Hold the game labels **Adds 9 to 15 Physical Damage to Attacks** as **T3**. When a badge cannot be read, the overlay prefixes a roll-based estimate with **≈**.

The tier next to each roll is red for T0, gold for T1 and steel for T2 and below. A downloaded update stays above the item until you choose Restart now or exit the app.

![Oath Heart tier badges and a simulated update-ready notification](update-ready.png)

For each detected tier badge, price check rereads the corresponding modifier and its numeric rolls. A warning identifies an unresolved row by its order, tier and any readable text.

![Unresolved fourth modifier with its T4 badge](scan-missing-row.png)

Ctrl+D fills **Item type** from the scanned base. To compare all idols, keep **Idol** and choose **Any base**. You can still change either filter.

![Item type prefilled for a scanned idol](idol-slot.png)

![Exact unique search for Shadowsilk Wraps after a clipped tooltip scan](shadowsilk-scan.png)

For consecutive checks, hover the next item and press your capture shortcut. The price-check window hides while the game redraws its tooltip and returns after the screenshot is taken.
