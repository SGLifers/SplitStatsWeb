# Pre-P2P leaderboard sources

The user supplied `stats.csv` and `ranked.csv` for publication on the Leaderboards page. The rows record a September 2, 2026 video snapshot. They cover seven statistics in each of All time, Season 1 and Season 2, plus Arena ranked points for Seasons 1 and 2. Each board contains ranks 1 through 100. No race records, complete player population or historical match details were supplied.

The files remain byte-for-byte unchanged. `scripts/import-legacy.py` generates the public JSON with the original display names, ranks, platforms, values and capture date. Source checksums and counts accompany the prepared data. Analysis/observation fields stay in these source files and are omitted from the published JSON. The static build excludes this source directory.

Source season labels are preserved. All time means all time in the supplied pre-P2P snapshot, rather than a merge with P2P community matches. Name similarity never links an archived player to a Discord identity. Unknown platforms remain unknown. Do not sum boards across seasons, infer records outside the top 100, or create player profiles from these observations.
