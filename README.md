# SplitStatsWeb

Frontend-only public SplitGate Lifers dashboard. Community leaderboards, player totals and the latest ten player/gamemode matches come from SplitStatsInfra's public API. The existing Super Sweats KOTH tournament archive remains available independently at `tournaments/super-sweats-koth-2026-10-04/`.

No backend, cloud credentials, bot tokens or private match archives belong here. The API URL in `site-config.json` is public configuration. It is intentionally empty until the AWS service is deployed on the operator machine; the community page then explains that it is not connected, while the tournament still works.

## Local checks and build

```sh
npm ci
npm test
npm run build
```

The static output is `dist/`. The Pages workflow preserves deployment from `main` but now validates/builds and uploads only `dist/`, excluding source tooling, CSVs and dependencies. Node 24 is used in CI. Community charts are rendered in the browser from read-only JSON, with no visitor login. Unknown statistics stay `—`, separate from numeric zero; combat metrics remain unavailable until collected.

Set `site-config.json` to `{"apiUrl":"https://YOUR_API_ROOT"}` after verifying the service's `/health`. Keep secrets out of this configuration. HTTPS is required except for explicit loopback development URLs. The AWS API CORS origin must match the site origin. GitHub Pages and an eventual S3/CloudFront host can serve the same frontend build.

## Tournament archive

The approved original `data.js` is retained byte-for-byte in the tournament directory and at its previous root location for reference. Its six matches, medal breakdowns and video links are preserved; scoreboard rows exist only for matches 1, 2, 3 and 5. The archive is separate from the community's latest-ten history APIs and default totals.

`build_data.py` is legacy extraction tooling and depends on an external workbook; it is not required for the web build. Reproducible cloud import tooling belongs in [SplitStatsInfra](https://github.com/djcowchaser/SplitStatsInfra), initially hosted there before an organization transfer.
