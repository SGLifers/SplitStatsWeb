# Pre-P2P leaderboard sources

The user supplied `stats.csv` and `ranked.csv` for publication on the Leaderboards page. The rows record a September 2, 2026 video snapshot. They cover seven statistics in each of All time, Season 1 and Season 2, plus Arena ranked points for Seasons 1 and 2. Each board contains ranks 1 through 100. These two files contain no race records, complete player population or historical match details. The completed, separately validated `outputs/final_race_leaderboards.csv` was subsequently located in the workspace and is preserved here as `races.csv`: 3,000 entries across 30 maps from the same snapshot. Race boards are all-time only, per the user’s instruction.

The files remain byte-for-byte unchanged. `scripts/import-legacy.py` generates the public JSON with the original display names, ranks, platforms, values and capture date. Source checksums and counts accompany the prepared data. Analysis/observation fields stay in these source files and are omitted from the published JSON. The static build excludes this source directory. `scripts/import-races.py` prepares the race JSON separately, preserving the original formatted times and exact integer centiseconds without floating-point conversion.

Source season labels are preserved. All time means all time in the supplied pre-P2P snapshot, rather than a merge with P2P community matches. Name similarity never links an archived player to a Discord identity. Unknown platforms remain unknown. Do not sum boards across seasons, infer records outside the top 100, or create player profiles from these observations.

## Replacement race source (2026-11-29)

`races.csv` is now an exact copy of the user-supplied `Race_Data.csv` from `Races for Dweeb (fixed)`. It replaces the initial workspace export; the earlier source remains in Git history. After matching map/rank keys and normalizing map labels and numeric metadata, all 3,000 ranks, formatted times, exact seconds, snapshot dates, confidence values and video positions agree. Twelve display names change from `@TV` to `'@TV`. The source bytes retain that apostrophe. The user subsequently confirmed it is a spreadsheet text escape, so the prepared website data displays those 12 names as `@TV`. Other names are unchanged.

The new file uses uppercase display map names, bracketed Onslaught labels, `TERRA13`, a different field/row order and `video_seconds` instead of `videos_seconds`. Only map identifiers are normalized for stable website navigation. Original CSV bytes and their SHA-256 remain preserved. No P2P match data or Discord links are changed.

## Leaderboard display labels

The historical source period `all` remains unchanged in the CSV/JSON. Its menu label is `Season 1 - 2 (before P2P)` for the current exports. The source extraction notes say the recorded Beta/Season 0 views were empty; the supplied Stats/Ranked CSVs contain no separate `season_0` rows. This establishes export availability, rather than a claim that every statistic lacked Season 0 in the game. The menu checks Season 0 availability per selected statistic/category; a statistic with nonempty Season 0 data can display `Season 0 - 2 (before P2P)` instead. No historical totals are summed or recalculated when relabeling.
