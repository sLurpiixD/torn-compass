# Torn Compass

[Install v0.2.0 with Tampermonkey](https://raw.githubusercontent.com/sLurpiixD/torn-compass/main/Torn-Compass.user.js) · [Review the script](./Torn-Compass.user.js)

Track a daily routine, choose a flower run, and compare training costs with actual income. Compass only reads data and records your choices. All game actions stay manual.

## Getting started

1. Open the install link in a browser with [Tampermonkey](https://www.tampermonkey.net/) enabled. Review the permissions and select Install or Update. If you see source code, use Tampermonkey Dashboard → Utilities → Install from URL with the same link.
2. Reload Torn and click **Compass** near the lower right. The mobile button uses a compass icon.
3. Upgrading from 0.1? Update the existing script in the same browser profile to keep its local data. Avoid running two copies. The main branch supplies future updates.

## Dashboard

- **Today** starts in Training at midnight TCT. Switch to Cans, War or Custom and use Edit routine to save a reusable checklist. Changing routines keeps only shared completed tasks. The last 90 recorded days are retained. The Torn Gym and VaultPilot links open their game pages and check for a visible companion panel when Compass renders. They do not share credentials or settings.
- **Museum** tracks 11 exotic flowers. Set the weekly goal and already exchanged total, then enter or import current inventory. The goal starts at 21 sets and resets its exchange counter each Monday at 00:00 TCT. Stock carries over. Suggestions favor longer trips with a shortfall and do not check overseas stock or cooldowns. After trading in Torn, use Log exchange before syncing again. If inventory already reflects the trade, correct the weekly total instead to avoid subtracting twice.
- **Progress** compares base stats with a 29/37/27/7 build in strength, defense, speed and dexterity order. Enter a total goal and save a snapshot. Each day has one replaceable snapshot. A linear forecast uses the latest and oldest comparable snapshot up to 30 days apart. It needs positive growth and can change with your routine.
- **Cash** totals manual transactions for the current TCT week. Record actual sales, war payouts and expenses in Torn dollars. A points exchange is not cash income until the points sell. Click the removal button twice to delete a mistaken entry.

## Optional Torn API access

Everything supports manual entry. Enter a key only in the relevant panel. Compass sends it to api.torn.com in an authorization header for that request sequence. It never saves the key or raw logs. Saved data lives in the userscript manager and is shared by tabs using that installation. Use a separate browser profile for separate datasets.

| Action | API selections | What happens |
| --- | --- | --- |
| Museum → Sync from Torn API | user inventory | Review flower counts before applying. Cached data may lag behind a trade. |
| Progress → Import battle stats | user battlestats | Preview base stats and save a snapshot. |
| Today → Check gym logs | user log and torn logtypes | Check matching training tasks from today's logs. |

Use a custom key limited to the selections you need. Never post keys in issues. Log matching checks up to five pages of relevant events and uses the exact default task names. It looks for 400E in 15 minutes before a detected refill, 150E within 15 minutes after a refill, and 100E at least 15 minutes after reaching 550E. These are estimates. Review the boxes after syncing. Other tasks stay manual.

## Development

Run `node build.cjs` then `node --test *.test.cjs` with Node 22 or newer. Edit the source modules and rebuild before committing. To generate a local browser smoke test with fake data, run `node testpage.cjs` and open the resulting smoke.html. Tests use simulated userscript storage and API responses. Live API permissions, browser extension behavior and in-game layout still need verification.

Maintained by [sLurpiixD](https://github.com/sLurpiixD).
