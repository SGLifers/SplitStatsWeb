import test from "node:test";
import assert from "node:assert/strict";
import {
  knownTotal,
  number,
  recentMatches,
  serviceRoot,
  modeLabel,
  mapLabel,
} from "../assets/model.js";
import { readFile } from "node:fs/promises";
import { JSDOM } from "jsdom";
test("friendly map and base mode names omit variant detail", () => {
  assert.equal(mapLabel("/MAP_Ozone_Night/Ozone_Night_Main"), "Ozone Night");
  assert.equal(mapLabel("/MAP_Core/Core_Main"), "Core");
  assert.equal(mapLabel("/MAP_Hammerhead/Hammerhead_Main?listen"), "Hammerhead");
  assert.equal(mapLabel("/MAP_Stadium/StadiumV2_Main"), "Stadium V2");
  assert.equal(mapLabel("/MAP_Simulation/SimulationAnomaly/SimulationAnomaly_Main"), "Simulation Anomaly");
  assert.equal(mapLabel("Custom_Map_Main"), "Custom_Map_Main");
  assert.equal(modeLabel("deathmatch"), "Deathmatch");
  assert.equal(modeLabel("koth"), "King of the Hill");
  assert.equal(modeLabel("multiteam_hotzone"), "Multi-team Hotzone");
  assert.equal(mapLabel("/MAP_Fracture/MultiTeam_Fracture"), "Fracture");
});
test("unknown differs from a real zero", () => {
  assert.equal(number(null), "—");
  assert.equal(number(0), "0");
  assert.equal(
    knownTotal(
      {
        totals: {
          totals: { "combat.kills": 0 },
          coverage: { "combat.kills": 0 },
        },
      },
      "combat.kills",
    ),
    null,
  );
  assert.equal(
    knownTotal(
      {
        totals: {
          totals: { "combat.kills": 0 },
          coverage: { "combat.kills": 1 },
        },
      },
      "combat.kills",
    ),
    0,
  );
});
test("recent lists are sorted and capped at ten", () => {
  const rows = Array.from({ length: 12 }, (_, i) => ({
    id: String(i),
    sortTime: `2026-11-${String(i + 1).padStart(2, "0")}`,
  }));
  assert.equal(recentMatches(rows).length, 10);
  assert.equal(recentMatches(rows)[0].id, "11");
});
test("public service configuration never accepts insecure remote endpoints", () => {
  assert.equal(serviceRoot(""), null);
  assert.equal(serviceRoot("https://example.com"), "https://example.com/");
  assert.throws(() => serviceRoot("http://example.com"));
  assert.throws(() => serviceRoot("https://user:secret@example.com"));
  assert.throws(() => serviceRoot("https://example.com/?token=secret"));
});
test("community page has accessible filters and a tournament view without archive links", async () => {
  const dom = new JSDOM(await readFile("index.html", "utf8"));
  const d = dom.window.document;
  for (const id of [
    "mode",
    "metric",
    "search",
    "status",
    "rankings",
    "matches",
    "medals",
  ])
    assert.ok(d.getElementById(id));
  assert.ok(d.querySelector("nav[aria-label]"));
  assert.equal(d.querySelectorAll('script[src="data.js"]').length, 0);
  assert.equal(d.querySelector('a[href="tournaments/super-sweats-koth-2026-10-04/"]'),null);
  assert.ok(d.querySelector('[data-view="tournaments"]'));
});
test("approved tournament artifact and scoreboard coverage are preserved", async () => {
  const old = await readFile("data.js", "utf8"),
    copy = await readFile(
      "tournaments/super-sweats-koth-2026-10-04/data.js",
      "utf8",
    );
  assert.equal(old, copy);
  const data = JSON.parse(
    copy.replace(/^window\.SPLITSTATS_DATA\s*=\s*/, "").replace(/;\s*$/, ""),
  );
  assert.equal(data.matches.length, 6);
  assert.equal(data.events.length, 1348);
  assert.deepEqual(
    [...new Set(data.scoreboards.map((r) => r.Match))],
    [1, 2, 3, 5],
  );
});


test('new tournament data is an exact copy of the approved original, which stays active',async()=>{
 const original=await readFile('tournaments/super-sweats-koth-2026-10-04/data.js','utf8');
 const expected=JSON.parse(original.replace(/^window\.SPLITSTATS_DATA\s*=\s*/, '').replace(/;\s*$/, ''));
 const data=JSON.parse(await readFile('data/tournaments/super-sweats-koth-2026-10-04.json','utf8'));
 assert.deepEqual(data,expected);
 const page=await readFile('tournaments/super-sweats-koth-2026-10-04/index.html','utf8');
 assert.match(page,/<title>SGL Super Sweats KOTH/);assert.match(page,/src="data.js/);
});


test('match-only names have no personal links or individual search/standings entries',async()=>{
 const {matchOnlyName,steamDisplayName}=await import('../assets/model.js');
 for(const value of ['Ace 0','ACE 9','Anonymous 1','Player 268','Unknown Player'])assert.equal(matchOnlyName(value),true);
 for(const value of ['Ace','Ace 0x','PlayerOne','Unknown Player Two'])assert.equal(matchOnlyName(value),false);
 assert.equal(steamDisplayName('Cass - Discord.gg/SGLifers'),'Cass');
 assert.equal(steamDisplayName('cowchaser | DISCORD.GG/sglifers'),'cowchaser');
 assert.equal(steamDisplayName('Jogabonito-Discord.gg/sglifers'),'Jogabonito');
});

test('ratios use matched profile inputs and show zero denominators without inventing values',async()=>{
 const {ratioValue}=await import('../assets/model.js');
 assert.equal(ratioValue({numerator:3,denominator:2,coveredMatches:1}),'1.50');
 assert.equal(ratioValue({numerator:3,denominator:4,coveredMatches:1},true),'75.0%');
 assert.equal(ratioValue({numerator:0,denominator:0,coveredMatches:1}),'—');
 assert.equal(ratioValue({numerator:3,denominator:0,coveredMatches:1}),'∞');
 assert.equal(ratioValue({numerator:3,denominator:0,coveredMatches:1},true),'—');
 assert.equal(ratioValue({numerator:0,denominator:5,coveredMatches:1},true),'0.0%');
 assert.equal(ratioValue({numerator:8,denominator:2,coveredMatches:1},true),'400.0%');
 assert.equal(ratioValue({numerator:3,denominator:2,coveredMatches:0}),'—');
 assert.equal(ratioValue(null),'—');
});
