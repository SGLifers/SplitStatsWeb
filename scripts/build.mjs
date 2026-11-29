import { mkdir, rm, cp } from "node:fs/promises";
await rm("dist", { recursive: true, force: true });
await mkdir("dist");
for (const path of ["index.html", "player.html", "admin.html", "assets", "data", "site-config.json", "tournaments"])
  await cp(path, "dist/" + path, { recursive: true });
console.log(
  "Built frontend-only dist/; no backend, source CSV or credentials are published.",
);
