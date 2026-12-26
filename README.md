# Torn Compass

[Install v0.9.0 with Tampermonkey](https://raw.githubusercontent.com/sLurpiixD/torn-compass/main/Torn-Compass.user.js) · [Review the script](./Torn-Compass.user.js)

Track a daily routine, plan Museum collections, and compare training costs with actual income. Compass only reads data and records your choices. All game actions stay manual.

## Getting started

1. Open the install link in a browser with [Tampermonkey](https://www.tampermonkey.net/) enabled. Review the permissions and select Install or Update. If you see source code, use Tampermonkey Dashboard → Utilities → Install from URL with the same link.
2. Reload Torn and click **Compass** on the left, halfway down. The mobile button uses a compass icon.
3. Upgrading from an older version? Update the existing script in the same browser profile to keep its local data. Avoid running two copies. The main branch supplies future updates.

## Personalize Compass

Cash amounts, battle stat snapshots, total goals, Museum inventory, weekly goals and exchange counts accept k, m, b and t (case insensitive). For example, 850k = 850,000 and 1.5m = 1,500,000. The result must be a whole number within the field limit. Dates and percentages keep their usual formats.

- **Progress → Total goal** accepts whole-stat counts with optional k, m, b or t suffixes, such as 10m, 20m, 100m and 1.5b. Pick a suggestion or enter your own goal, then press Save goal. The goal saves independently of the battle stats snapshot and target shares.
- **Progress → Edit target shares** sets the four percentages independently of the total stat goal. Current shares come from the latest snapshot. Targets start at 29/37/27/7, accept two decimal places, and must total 100%. This does not change Torn Gym.
- **Today → Add or manage reminders** lets you enter a name and select Every day, Torn City or a destination. Racing starts as a daily reminder. Hunting appears on arrival in South Africa. Remove either in the same menu.
- Reminders have a separate count across all routines. Supported reminders can be checked automatically once per TCT day. Visibility uses Torn’s page location attributes without extra API calls. If the page does not report the location, reload it after landing. An identically named routine task takes precedence.

## Dashboard

- **Today** starts in Training at midnight TCT. Switch to Cans, War or Custom and use Edit routine to save a reusable checklist. Changing routines keeps only shared completed tasks. The last 90 recorded days are retained. The Torn Gym and VaultPilot links open their game pages and check for a visible companion panel when Compass renders. They do not share credentials or settings.
- **Museum** supports all 12 [Museum exchanges](https://wiki.torn.com/wiki/Museum). Choose a collection and click **Refresh inventory** to fetch and save its counts immediately. This overrides the manual edit hold. Cached responses can lag behind Torn. The optional preview and manual entry remain available. Automatic inventory sync follows the selected collection. Today shows its next missing item. Each collection has its own stock, goal and weekly exchange history. Flowers retain your existing data. Other goals start at one exchange. Base points exclude event bonuses.
- **Progress** compares base stats with your configured target shares in strength, defense, speed and dexterity order. Set a total goal and separately save or sync snapshots. Each day has one replaceable snapshot. A linear forecast uses the latest and oldest comparable snapshot up to 30 days apart. It needs positive growth and can change with your routine.
- **Cash** imports supported personal transactions automatically for the current TCT week, shows their source, and keeps a local ledger. It totals actual income, training purchases, other costs, and net cash flow. Faction balance credits are displayed separately. A Museum exchange is not cash income until points sell. Manual transactions remain available for unsupported events. Click the removal button twice to delete a mistaken entry; removed API entries stay ignored.

## Optional Torn API access

Open **Settings** and enter a 16-character key. Select the data sources it can access, then choose **Save settings**. Automatic sync starts immediately when enabled and checks every 15 minutes while a Torn tab is visible. With auto-sync off, use **Log data now**. No key is needed for manual tracking.

- Drag the floating button or the panel header with mouse or touch. Their locations are saved separately. Use **Reset positions** to return both to the left.
- **Log data now** pulls enabled sources together and saves successful results. A 15-minute pause protects manual changes to stats or inventory. Automatic pulls replace current inventory and today's snapshot when the hold expires. Torn may cache responses. Close or save unfinished forms to resume automatic sync.
- **Export JSON** downloads your local history, including up to 100 sync records. It excludes the key. The file may include private task names, financial entries, and stats. Keep it private.
- Keys are stored in userscript manager storage on this profile, not encrypted by Compass. **Forget key** removes the local copy and stops future requests. To revoke a key, use Torn. API calls go to api.torn.com with an authorization header. Raw personal logs are not retained. One-off checks still work without saving a key.
- **Activity logs** uses the personal log endpoint, which Torn documents as requiring Full Access. Leave this off if you prefer manual tracking. Keys are stored locally when saved. Today also supports a one-time check without saving a key.
- **Racing** requires a detected finish. **Hunting** requires a recognized hunt. The default reminders and matching checklist labels work across routines. Joining a race, a crash, or a skill update alone doesn't count.
- **Morning candy jump** looks for candy in the 15 minutes before Ecstasy and at least 400E trained within 15 minutes afterward. **Prepare the overnight Xanax stack** uses successful Xanax use from 10:00 to before 16:00 TCT (6 PM to midnight Philippine time) as a proxy. It cannot confirm your intent. Exact **Xanax**, **Ecstasy**, **Candy jump**, and **Museum exchange** tasks also work.
- Museum logs must identify the collection and quantity. Ambiguous events are skipped. The weekly tally uses the greater of the existing tally and verified sets since Monday, with recognized log IDs retained across overlapping and partial checks. A manual total correction establishes a new baseline for later events. Sync inventory for stock. Only log a trade manually if it hasn't already been counted. Review unknown events manually.

| Action | API selections | What happens |
| --- | --- | --- |
| Museum → Refresh inventory | user inventory | Save counts for the selected collection. Cached data may lag behind a trade. |
| Progress → Import battle stats | user battlestats | Preview base stats and save a snapshot. |
| Today → Check activity logs / Museum → Sync exchange logs | user log and torn logtypes | Match daily activities and weekly Museum exchanges. |
| Cash → Sync cash now | user log, torn logtypes, torn items | Import supported sales, purchases, and faction payouts; classify purchases by item. |

Enable user inventory, user battlestats, user log, torn logtypes and torn items for all four sources. Never post keys in issues. Log matching checks up to five pages each of daily activities and weekly Museum events and uses the exact default task names. It looks for 400E in 15 minutes before a detected refill, 150E within 15 minutes after a refill, and 100E at least 15 minutes after reaching 550E. These are estimates. Review the boxes after syncing. Unchecking a task overrides automatic checks for that day. Other tasks stay manual.

## Automatic cash ledger

- **Income:** point sales, supported item market/bazaar/shop sales, direct faction payday, and recognized hunting logs with explicit income fields. Point sales can come from any source; the script does not assert that all sold points originated in the Museum.
- **Expenses:** supported item market, bazaar and home/overseas shop purchases, plus point purchases. Flower purchases, Xanax, Ecstasy, candy and energy drinks are classified from item IDs and the Torn item catalog when available. Unknown or mixed purchases are grouped as Other expenses. Only actual reported amounts are used, never estimated market values or an assumed fee.
- **Faction credits:** positive organized-crime faction balance credits are shown separately from direct cash. Withdrawals and other internal transfers are not imported, so the totals are not intended to reconcile your entire wallet balance.
- Automatic import checks up to five pages of supported logs in the current TCT week. It does not backfill earlier weeks, read arbitrary logs or cover every money movement (e.g. stock transactions, direct trades and unsupported payouts). Use manual entries for missing sources. If the item catalog is unavailable, unknown purchases may be classified as Other expenses.
- Exact matches to manual entries (same date, amount and compatible category) are linked by log ID instead of duplicated. If the category and date match but the amounts differ, review the possible overlap in Cash and choose Add or Skip. Skipped and removed IDs are retained so repeated syncs don't restore them.
- Point refills, Museum exchanges, free faction items and using already-purchased consumables do not create new cash charges. Actual point purchases are counted separately from refills.
- Auto-sync requires a saved Full Access key for the personal logs, and a visible Torn tab. With auto-sync off, run Sync cash now or Log data now manually.

## Weekly travel plan

Museum groups outstanding purchases by destination, longest flights first. Standard and private airstrip times cover one round trip each, excluding shopping time, boosts, stock delays and extra trips for capacity. Domestic items remain in the inventory table. The points estimate counts only complete exchanges still needed for your weekly goal, before bonuses.

The offline travel table uses [Torn Wiki travel facts](https://wiki.torn.com/wiki/Travel) from the [December 16, 2026 snapshot](https://github.com/Verified-Madgod/torn-wiki) via torn-knowledge. Run `node build.cjs ../torn-knowledge/data/travel.json` to refresh the local copy and rebuild. Review changes and rerun tests before releasing.

## Local planning tools

- **Cash** shows recorded net cash over the last seven TCT days including today. The independent forecast takes your daily salary, weekly income from other sources, non-can costs and savings target. It caps affordable whole cans at the slots you enter. Include all expected recurring items yourself, even those imported to the ledger. Monthly projections use 365/12 days.
- **Museum** compares outstanding foreign purchases once counts are saved. Supply current positive resale margins after fees and costs. Leave zero for unknown margins. The calculator groups items by destination, rounds up trips to cover the deficit and ranks by adjusted dollars per minute. It assumes no extra purchases. It does not estimate the value of exchanging a set. Lost [natural energy](https://wiki.torn.com/wiki/Energy) uses complete ticks from the same starting energy per trip. Set the effective can yield after perks to value losses proportionally.
- **Today** estimates [Halloween](https://wiki.torn.com/wiki/Halloween) attacks, new treats and a single Dark Power exchange. Use your own basket chance, expected multiplier and attack success rate.

Scenarios are stored locally and never post transactions, record attacks or alter inventory. Prices, event assumptions and cooldown slots are manual. Cash inputs support k/m/b/t up to 1t. No extra API access is needed.

## Development

Run `node build.cjs` then `node --test *.test.cjs` with Node 22 or newer. Edit the source modules and rebuild before committing. To generate a local browser smoke test with fake data, run `node testpage.cjs` and open the resulting smoke.html. Tests use simulated userscript storage and API responses. Live API permissions, browser extension behavior and in-game layout still need verification.

Maintained by [sLurpiixD](https://github.com/sLurpiixD).

