# Market and currencies

[Project overview](../README.md)

Open **Market** from the title bar. Browse by category, search by name and compare the median asking price with the lowest offer. The count beneath the minimum includes listings within 10% of that price. Gloomsilver and Rivenstone appear side by side at the current quoted rate. Low-confidence prices are visible by default.

![Market categories and prices](market.png)

Market and Price Check check the public feed when the scanner starts and then every five minutes. Unchanged files are revalidated without downloading the listings again. Temporary page errors are retried; the last complete snapshot remains visible with its original time if the update fails. The game's API refreshes about every five minutes and caches market files for up to two minutes. [Broken Oath public API](https://playbrokenoath.com/api)

**Recently missing from the market** shows previous asks for up to 30 minutes while the app is running. It compares two recent, complete snapshots of the same league. These rows are not active offers and do not enter price calculations. Their disappearance does not prove a sale.

## Read a price chart

- **Compare offers.** Hover an item to inspect a sample. Open its card for listings, sellers and exact modifier rolls.
- **Inspect a snapshot.** Hover the chart to see its time, minimum, median and listing count. One point means only one observation is available.
- **Read Change.** The app compares the current median with the earliest comparable snapshot in the selected period. A dash means insufficient history. A zero means the medians match.

Market defaults to **24 hours**. The collector aims for one observation per hour, keeps hourly detail for the last 48 hours and uses daily observations for longer periods. Missing hours are left blank in the archive. Market shows the latest archive timestamp separately from current asks and marks it as delayed after two hours in an active trade league. [Shared market history](https://github.com/KhassGit/oath.tools/tree/market-history)

On the **7 days** and **30 days** charts, the horizontal axis shows calendar days in UTC. Hover a solid dot for the actual capture time. A hollow dot on a dashed line repeats the previous asking price because that day has no new price observation.

When oath.tools has a newer confirmed market snapshot for the same league, the chart uses it without waiting for the history collector. If a complete snapshot has no matching offers, it does not add a zero-price dot. A capped sample may still omit offers.

## Find a drop source

Hover a unique to see its known drop sources. A global drop can have a favoured zone. The multiplier applies to its selection weight within a unique roll. Special sources appear by name. An unconfirmed source means the game tables did not identify a location.

![A unique item preview](market-item.png)

![Individual listings and rolled modifiers](market-lots.png)

## Find uniques by effect

Choose **Market → Uniques** and enter `Cold` in **Modifier text**. The filter checks unique effects and base implicits independently of the item name. Hover a result to see the matching words highlighted. Open the item to compare individual listings and their rolls.

![Cold highlighted in a matching unique modifier](market-modifiers.png)

## Currency exchange

**Market → Currencies** shows the best buy and sell offers in Gloomsilver, with listing and seller counts. Conversions use the lowest direct Gloomsilver ask, or the highest reverse bid when no ask is available. With no direct quote the native amount stays visible. The 24-hour currency chart tracks the quoted market estimate in Gloomsilver per unit. It starts with the first recorded exchange quote.

![Direct currency exchange offers](currencies.png)

Hover a unique to see its item art, rolls, rarity flags and relative drop weight. Known Guardian and chase sources include their recorded requirements. A weight is relative within a loot pool. The card uses the available window height and scrolls for longer items.

**Gold per unit** shows the lowest direct gold asking price per unit in the snapshot. A dash means no direct gold listing was observed.

Personal stats and the HUD value positive pouch receipts in Rivenstones using the latest available Market quotes. The hourly figure divides priced receipts by elapsed game-log time within the selected sessions. The curve accumulates receipts in one-minute buckets and is repriced at the same rates as the total. Unquoted currencies are listed separately. Older sessions keep their balances; their timeline is reconstructed when the original game log is still available.

## Read the Exchange HUD

**Saved quote** is an older rate, not a live offer. **Manual rate** is the rate you set. These are the messages you'll see when the HUD has no usable rate:

| HUD status | What it means |
| --- | --- |
| **No offers** | A fresh, complete snapshot contained no exchange quote the HUD could use. |
| **Incomplete sample** | The API returned only part of the listings. There was no usable quote in that sample; other offers may exist. |
| **No market data** | The HUD couldn't confirm the market data it needed. This is not a zero price. |

If a quote is missing, keep the native currency amount and check Market again after it refreshes. The HUD's exchange rates describe offers, not completed trades.

**HUD** in the top bar controls the persistent, click-through in-game panel. Ctrl+Shift+H toggles it without opening Market or taking keyboard focus. Change the binding in Settings. The HUD uses confirmed currency pickups in Rift maps. Its hourly rate uses time spent in those maps. The wallet view includes all recorded credits, including sales. Income from sources that only produce a wallet change cannot be attributed to map loot. [HUD settings](hud-settings.png).

## Market Wayback

Open **Market → Market Wayback** and select an observation time in UTC from the league shown above the table. Both the observation and original listing timestamps use UTC in this archive; live Market keeps using the player’s local time. The archive stores individual asks from the same verified public API capture as the price chart, but not seller names, friend codes, listing IDs, exact mods or raw items. Prices are total per lot in the original currencies. The archived table cannot be used to contact anyone or purchase anything.

The selectable feed shows Latest, then at most one successful observation per UTC hour for the most recent 48 hours, then the last available observation per older UTC date for up to 30 UTC days total. Missing dates and hours are not backfilled. The app downloads only the observation selected, never the full archive. It starts when collection is deployed. Older chart points contain only aggregates, so individual historical asks cannot be reconstructed. Source caps and omitted invalid or unpriced rows are labeled as partial. No comparison turns disappearance into proof of a sale. The 30-day limit controls the active feed; Git keeps its ordinary revision history.
