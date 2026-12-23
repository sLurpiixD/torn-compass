# Torn Compass

[Install v0.5.0 with Tampermonkey](https://raw.githubusercontent.com/sLurpiixD/torn-compass/main/Torn-Compass.user.js) · [Review the script](./Torn-Compass.user.js)

Track a daily routine, choose a flower run, and compare training costs with actual income. Compass only reads data and records your choices. All game actions stay manual.

## Getting started

1. Open the install link in a browser with [Tampermonkey](https://www.tampermonkey.net/) enabled. Review the permissions and select Install or Update. If you see source code, use Tampermonkey Dashboard → Utilities → Install from URL with the same link.
2. Reload Torn and click **Compass** on the left, halfway down. The mobile button uses a compass icon.
3. Upgrading from 0.1 or 0.2? Update the existing script in the same browser profile to keep its local data. Avoid running two copies. The main branch supplies future updates.

## Personalize Compass

- **Progress → Total goal** accepts whole-stat counts with optional k, m, b or t suffixes, such as 10m, 20m, 100m and 1.5b. Pick a suggestion or enter your own goal, then press Save goal. The goal saves independently of the battle stats snapshot and target shares.
- **Progress → Edit target shares** sets the four percentages independently of the total stat goal. Current shares come from the latest snapshot. Targets start at 29/37/27/7, accept two decimal places, and must total 100%. This does not change Torn Gym.
- **Today → Add or manage reminders** lets you enter a name and select Every day, Torn City or a destination. Racing starts as a daily reminder. Hunting appears on arrival in South Africa. Remove either in the same menu.
- Reminders have a separate count across all routines. Supported reminders can be checked automatically once per TCT day. Visibility uses Torn’s page location attributes without extra API calls. If the page does not report the location, reload it after landing. An identically named routine task takes precedence.

## Dashboard

- **Today** starts in Training at midnight TCT. Switch to Cans, War or Custom and use Edit routine to save a reusable checklist. Changing routines keeps only shared completed tasks. The last 90 recorded days are retained. The Torn Gym and VaultPilot links open their game pages and check for a visible companion panel when Compass renders. They do not share credentials or settings.
- **Museum** tracks 11 exotic flowers. Set the weekly goal and already exchanged total, then enter or import current inventory. The goal starts at 21 sets and resets its exchange counter each Monday at 00:00 TCT. Stock carries over. Suggestions favor longer trips with a shortfall and do not check overseas stock or cooldowns. After trading in Torn, use Log exchange before syncing again. If inventory already reflects the trade, correct the weekly total instead to avoid subtracting twice.
- **Progress** compares base stats with your configured target shares in strength, defense, speed and dexterity order. Set a total goal and separately save or sync snapshots. Each day has one replaceable snapshot. A linear forecast uses the latest and oldest comparable snapshot up to 30 days apart. It needs positive growth and can change with your routine.
- **Cash** totals manual transactions for the current TCT week. Record actual sales, war payouts and expenses in Torn dollars. A points exchange is not cash income until the points sell. Click the removal button twice to delete a mistaken entry.

## Optional Torn API access

Open **Settings** and enter a 16-character key. Select the data sources it can access, then choose **Save settings**. Automatic sync starts immediately when enabled and checks every 15 minutes while a Torn tab is visible. With auto-sync off, use **Log data now**. No key is needed for manual tracking.

- Drag the floating button or the panel header with mouse or touch. Their locations are saved separately. Use **Reset positions** to return both to the left.
- **Log data now** pulls enabled sources together and saves successful results. A 15-minute pause protects manual changes to stats or inventory. Automatic pulls replace current inventory and today's snapshot when the hold expires. Torn may cache responses. Close or save unfinished forms to resume automatic sync.
- **Export JSON** downloads your local history, including up to 100 sync records. It excludes the key. The file may include private task names, financial entries, and stats. Keep it private.
- Keys are stored in userscript manager storage on this profile, not encrypted by Compass. **Forget key** removes the local copy and stops future requests. To revoke a key, use Torn. API calls go to api.torn.com with an authorization header. Raw personal logs are not retained. One-off checks still work without saving a key.
- **Activity logs** uses the personal log endpoint, which Torn documents as requiring Full Access. Leave this off if you prefer manual tracking. Keys are stored locally when saved. Today also supports a one-time check without saving a key.
- **Racing** requires a detected finish. **Hunting** requires a recognized hunt. The default reminders and matching checklist labels work across routines. Joining a race, a crash, or a skill update alone doesn't count.
- **Morning candy jump** looks for candy in the 15 minutes before Ecstasy and at least 400E trained within 15 minutes afterward. **Prepare the overnight Xanax stack** uses successful Xanax use from 10:00 to before 16:00 TCT (6 PM to midnight Philippine time) as a proxy. It cannot confirm your intent. Exact **Xanax**, **Ecstasy**, **Candy jump**, and **Museum exchange** tasks also work.
- Museum logs must identify flower sets and quantities. The weekly tally uses the greater of the existing tally and verified sets since Monday. A manual total correction establishes a new baseline for later events. Sync inventory for stock. Only log a trade manually if it hasn't already been counted. Review unknown events manually. Cash entries stay manual.

| Action | API selections | What happens |
| --- | --- | --- |
| Museum → Sync from Torn API | user inventory | Review flower counts before applying. Cached data may lag behind a trade. |
| Progress → Import battle stats | user battlestats | Preview base stats and save a snapshot. |
| Today → Check activity logs | user log and torn logtypes | Match daily activities and weekly flower exchanges. |

Enable user inventory, user battlestats, user log and torn logtypes for all three sources. Never post keys in issues. Log matching checks up to five pages each of daily activities and weekly Museum events and uses the exact default task names. It looks for 400E in 15 minutes before a detected refill, 150E within 15 minutes after a refill, and 100E at least 15 minutes after reaching 550E. These are estimates. Review the boxes after syncing. Unchecking a task overrides automatic checks for that day. Other tasks stay manual.

## Development

Run `node build.cjs` then `node --test *.test.cjs` with Node 22 or newer. Edit the source modules and rebuild before committing. To generate a local browser smoke test with fake data, run `node testpage.cjs` and open the resulting smoke.html. Tests use simulated userscript storage and API responses. Live API permissions, browser extension behavior and in-game layout still need verification.

Maintained by [sLurpiixD](https://github.com/sLurpiixD).

