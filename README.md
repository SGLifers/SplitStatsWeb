# SplitStatsWeb

Frontend-only SplitGate Lifers leaderboards with Ranked, Stats, Races, Matches and Tournaments sidebar views. Stats contains the recorded statistics and individual all-time medals. Matches contains the latest ten community matches and expandable scoreboards. Ranked is archived for Seasons 1 and 2; P2P Ranked offers Points, Teams, Duels and FFA from the supplied manual snapshot. Races are all-time only, with no season selector: 30 maps with their original top 100 times, plus map selection and local player search.

The pre-P2P archive contains exactly 23 complete top-100 boards (2,300 rows) from the supplied `stats.csv` and `ranked.csv`: seven stats for All time, Season 1 and Season 2, plus two Arena ranked-points boards. Its source snapshot is September 2, 2026. Original rank, name, platform and value are preserved in the source archive, including ties and unknown platforms. Platform is omitted from the displayed leaderboard tables. These global top-100 observations are independent of P2P community coverage and are never joined to Discord profiles by name. The season menu uses Season 1 (before P2P), Season 2 (before P2P), Season 1 - 2 (before P2P), and P2P. The combined label includes Season 0 only when that selected stat has separate Season 0 data; the current exports have none. The original combined source records are retained without summing seasons. Historical statistic menus contain only nonempty boards in the selected source period; unsupported choices such as Deaths are omitted and old URLs fall back to an available statistic. Ranked has only Season 1, Season 2 and P2P; no combined historical Ranked data is offered. P2P statistics that may be collected later retain Coming Soon placeholders rather than fabricated zeros. P2P portal-flank and through-portal counts are explicitly labeled as recorded medal awards.

The supplied fixed `Race_Data.csv`, preserved as `sources/legacy/races.csv`, provides 3,000 entries from the same pre-P2P snapshot. It replaces the initial workspace export: all ranks and times agree, while 12 supplied display names include a leading apostrophe that the user confirmed is a spreadsheet escape; the website displays `@TV`. Race times retain their original `mm:ss.hh` strings and integer centiseconds; source ranks and ties are preserved, with fastest times first. These boards have no season dimension. Regenerate them with `python scripts/import-races.py` and independently reconcile them using `python -m unittest discover -s tests -p test_races.py -v`.

Source CSVs live in `sources/legacy/`; only the prepared leaderboard JSON files in `data/` are included in the site build. Regenerate it with `python scripts/import-legacy.py`. `python -m unittest discover -s tests -p test_legacy.py -v` independently reconciles every public row and source checksum. The import does not aggregate across seasons or infer missing stats. The tournament archive remains independent at `tournaments/super-sweats-koth-2026-10-04/`.

Player names in scoreboards, medal rankings, standings and search link to `player.html?id=<public-player-id>`. Direct URLs survive refresh and can include `season=<id>`. Each player page has all-time or season totals, the latest ten matches in that period, and individual all-time medal counts. All recorded humans have player pages. Link status is shown only in the authenticated Admin player-link view; public scoreboards, standings, medal leaders, search and player pages show names without identity labels. Their totals group by observed game name; shared names can represent different people. Duplicate names within a match remain separate. Admin linking moves reviewed history without double counting. Unknown player IDs show a clear error without exposing private identity information.

Select a season to view its player totals, gamemode rankings and latest ten matches. The initial post-shutdown season is displayed as P2P while retaining its existing `initial` identifier and history. It includes all collected community history until an administrator starts another season. Native scoreboard coverage adds XP, kills, deaths and damage for supported TDM/FFA/KOTH/Takedown/Arena Royale, Domination and Multi-team Hotzone matches; KOTH Hill Time retains an unverified unit. Arena Royale shows the selected/current arena from validated memory metadata, with an unknown-arena fallback. Its Top 3/Top 5 medals are displayed without inferring an exact placement. Unknown values differ from zero. Leaderboard tables show Rank, Player and Total/Time, without a Coverage column; historical snapshot text and the Leaderboards footer are omitted. Match summaries show UTC dates, mode, map, score, verified winner, finish reason and human player count. Expandable team scoreboards omit the Medals column and collection diagnostics. Unknown historical team-winner mappings stay unknown. Bots do not appear in player totals or recent human rows. Exact loadout/rules variants remain unspecified when the collector cannot establish them.

No backend, cloud credentials, bot tokens or private match archives belong here. The API URL in `site-config.json` is public configuration. It points to the deployed statistics API in us-west-2. A fresh service has no community results until hosts submit matches; the tournament archive remains independently available.

## Local checks and build

```sh
npm ci
npm test
npm run build
```

The static output is `dist/`. The Pages workflow preserves deployment from `main` but now validates/builds and uploads only `dist/`, excluding source tooling, CSVs and dependencies. Node 24 is used in CI. Community charts are rendered in the browser from read-only JSON, with no visitor login. Unknown statistics stay `—`, separate from numeric zero; combat metrics remain unavailable until collected.

Set `site-config.json` to `{"apiUrl":"https://YOUR_API_ROOT"}` after verifying the service's `/health`. Keep secrets out of this configuration. HTTPS is required except for explicit loopback development URLs. The AWS API CORS origin must match the site origin. GitHub Pages and an eventual S3/CloudFront host can serve the same frontend build.

## Tournaments

The sidebar's Tournaments view uses a tournament dropdown to open Super Sweats KOTH at `?view=tournaments&tournament=super-sweats-koth-2026-10-04`. It preserves the event's six matches, named teams, video timestamps, Players/Teams/Matches medal breakdowns, four individual scoreboards and roster fallbacks for the other two matches. It uses an exact JSON copy of the approved source, independently of community API availability, season filters or totals. Refresh retries failed catalog/results loads. Switching views fences late requests so tournament responses cannot overwrite community Stats/Matches.

`data/tournaments/catalog.json` defines event IDs, titles, data paths, descriptions and reviewed video links. Add future events to this catalog with compatible JSON data; event data remains separate from the community projections. The renderer uses text nodes for archive names and does not infer Discord identity links. The original standalone KOTH page remains active and unchanged for comparison; links to it were removed from the home page. Player-page navigation now opens the new Tournaments view.

## Tournament archive

The approved original `data.js` is retained byte-for-byte in the tournament directory and at its previous root location for reference. Its six matches, medal breakdowns and video links are preserved; scoreboard rows exist only for matches 1, 2, 3 and 5. The archive is separate from the community's latest-ten history APIs and default totals.

`build_data.py` is legacy extraction tooling and depends on an external workbook; it is not required for the web build. Reproducible cloud import tooling belongs in [SplitStatsInfra](https://github.com/SGLifers/SplitStatsInfra).

## Administrator player links

Open **Admin** (`admin.html`) and sign in with Discord. The backend verifies the current server administrator role or owner allowlist; visitors cannot fetch the private review data. The existing SGL PKCE login is reused, so no extra Discord redirect configuration is required. The browser keeps the session in page memory only and clears it on sign-out/reload.

The page lists observed game names beside a searchable/paginated Discord member directory. Select a row and a member, optionally replace the observed spelling with the original Steam username, then choose **Preview links**. The preview shows the 20-character log spelling and any ownership conflicts. **Save reviewed links** submits up to 25 links and displays each background job's result. An uncertain save can be retried with the same request identity. Successful links backfill retained results; refresh names to see what remains unlinked. Known bots are excluded, and duplicate participant names can still require an explicit per-match resolution.

The private directory requires the SGL Discord application's Server Members intent, enabled for the deployed application. Public community statistics remain readable without sign-in. No roster, bearer token or private API result belongs in a site build or test fixture.

Find a player filters the leaderboard table directly, retaining original source ranks and player-page links. It does not render a separate result list beneath the filters. The Matches view opens directly into its latest-ten match list without an introductory description.

Leaderboard refresh timestamps sit next to the Refresh button. Redundant period labels above board titles are omitted. Community/player match columns are Mode, Map, Score, Winner, Ended, Players and Date (UTC); dates stay in UTC without repeating the timezone in every row. Tournament selection uses the shared filter row rather than nested sidebar entries.

## P2P Ranked

The 2026-11-29 one-time supplied snapshot is preserved in `sources/ranked/p2p-2026-11-29.txt`. Run `python scripts/import-p2p-ranked.py` to regenerate `data/p2p-ranked.json`. It includes exactly 43 Points rows, 11 Teams rows, 24 Duels rows and one FFA row. Display names omit parenthetical role/status annotations, which remain in the source and prepared metadata. Supplied ranks, both Kr33d entries, tied scores, zeros, negative values and Unicode are preserved. No names are linked to Discord accounts or combined with community match totals. The collection date/time was not supplied; `providedOn` records when the user supplied it, without inventing a refresh timestamp.

`assets/ranked.js` is the data-source adapter. By default it loads the static snapshot. A future public HTTPS API can replace that source by adding `rankedDataUrl` to `site-config.json`; no renderer change or AWS deployment is needed. Requests omit credentials and reject redirects. The API must allow the website origin through CORS and return `schemaVersion: 1` and a `boards` array with IDs `points`, `teams`, `duels`, `ffa`. Each board has `rows` of `{rank, displayName, value}`: positive integer rank in supplied order, Unicode name, signed integer score. Duplicate names and tied ranks are allowed and remain separate. An optional `updatedAt` UTC ISO timestamp drives the existing header timestamp; omit it when unknown. Extra source metadata is not used to infer identities. Failed or malformed responses show an error with Refresh retry, never fabricated zero rankings.

P2P selection and search are bookmarkable with, for example, `?view=ranked&period=initial&stat=duels`. Season 1 and Season 2 retain their original Arena ranked-points data. Community stats, match history, races, tournaments and the original tournament comparison page are unchanged.
