import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { JSDOM } from "jsdom";
import * as model from "../assets/model.js";
const pause = (ms = 35) => new Promise(resolve => setTimeout(resolve, ms));
async function mount({ configured = true, native = false, page = "index", id, season, xss = false, matches = 0, unlinked = false, arena = false, teams = false } = {}) {
  const fixtures = JSON.parse(await readFile(native ? "tests/fixtures/native-api.json" : "tests/fixtures/public-api.json", "utf8"));
  const player = fixtures.players?.players.find(p => p.displayName === "Rénée") || Object.values(fixtures).find(v => v.playerId && v.totals);
  if (teams) {
    for (const match of fixtures.matches.matches) {
      match.mode = "multiteam_domination"; delete match.modeLabel;
      match.players = [
        {...match.players[0], team:"<Green>", teamIndex:3},
        {...match.players[0], displayName:"Blue player", team:"Blue", teamIndex:1},
        {...match.players[0], displayName:"Unknown team", team:null},
      ];
    }
  }
  if (arena) {
    for (const match of fixtures.matches.matches) { match.mode = "arena_royale"; delete match.modeLabel; match.map = "Outskirts"; }
    fixtures.medals.medals = [{ key: "MD_Hangman_Top3", count: 1, playerCount: 1, leaders: [{ ...player, value: 1 }] }];
  }
  if (unlinked) {
    function mark(value) {
      if (!value || typeof value !== "object") return;
      if (value.playerId || value.metrics && value.displayName) { value.identityStatus = "unlinked"; value.identityBasis = unlinked === "duplicate" ? "match_participant" : "game_name"; }
      Object.values(value).forEach(mark);
    }
    mark(fixtures);
  }
  const query = new URLSearchParams({ id: id ?? player.playerId });
  if (season) query.set("season", season);
  const dom = new JSDOM(await readFile(page + ".html", "utf8"), { url: "https://example.test/SplitStatsWeb/" + (page === "player" ? "player.html?" + query : ""), runScripts: "outside-only" });
  const w = dom.window;
  Object.assign(w, model);
  w.AbortSignal = globalThis.AbortSignal;
  if (matches) fixtures.matches.matches = Array.from({ length: matches }, (_, i) => ({ ...fixtures.matches.matches[0], id: String(i), sortTime: `2026-11-${String(i + 1).padStart(2, "0")}` }));
  if (xss) {
    fixtures.leaderboards.rows[0].displayName = "<img src=x onerror=alert(1)>";
    fixtures.matches.matches[0].players[0].displayName = "<img src=x onerror=alert(1)>";
    if (fixtures.medals.medals[0]) fixtures.medals.medals[0].leaders[0].displayName = "<img src=x onerror=alert(1)>";
  }
  const calls = [];
  w.fetch = async input => {
    const raw = String(input); calls.push(raw);
    const key = raw === "site-config.json" ? raw : decodeURIComponent(new URL(raw).pathname.replace("/v1/stats/", ""));
    let value = fixtures[key];
    if (key === "site-config.json" && !configured) value = { apiUrl: "" };
    return { ok: !!value, status: value ? 200 : 404, json: async () => structuredClone(value) };
  };
  const moduleCode = async file => (await readFile(file, "utf8")).replace(/^import[\s\S]*?;\r?\n/gm, "").replace(/^export /gm, "");
  w.eval(await moduleCode("assets/view.js"));
  w.eval(await moduleCode(page === "player" ? "assets/player.js" : "assets/stats.js"));
  await pause();
  return { w, dom, calls, fixtures, player };
}

test("community shows expandable latest ten matches before all-time individual medals", async () => {
  const { w, dom, calls } = await mount({ matches: 12 });
  const d = w.document;
  assert.equal(d.querySelectorAll("#matches details").length, 10);
  assert.equal(d.querySelector("#matches details").open, true);
  assert.ok(d.getElementById("matches").compareDocumentPosition(d.getElementById("medals")) & w.Node.DOCUMENT_POSITION_FOLLOWING);
  assert.ok(d.querySelector("#matches table"));
  assert.ok(d.querySelector("#medals .medal-count"));
  assert.equal(d.querySelectorAll("#medals select, #medals button").length, 0);
  assert.equal(d.getElementById("player-panel"), null);
  assert.ok(calls.some(c => c.endsWith("/medals")));
  assert.ok(calls.filter(c => c.includes("/medals")).every(c => !new URL(c).search));
  dom.window.close();
});

test("native scoreboard renders real zero and player-page links with season context", async () => {
  const { w, dom } = await mount({ native: true });
  const d = w.document;
  assert.ok([...d.querySelectorAll("#matches td")].some(cell => cell.textContent === "0"));
  assert.match(d.getElementById("matches").textContent, /XP|Kills|Damage|Deaths/);
  const link = d.querySelector("#matches a");
  assert.equal(new URL(link.href).pathname, "/SplitStatsWeb/player.html");
  assert.equal(new URL(link.href).searchParams.get("season"), "initial");
  assert.ok(d.querySelector("#rankings a[href*='player.html']"));
  dom.window.close();
});

test("team scoreboards show safe display names sorted by native team group", async () => {
  const {w,dom} = await mount({native:true,teams:true});
  const table = w.document.querySelector("#matches table");
  assert.match(table.textContent,/Team/);
  assert.match(table.textContent,/Multi-team Domination/);
  const rows = [...table.querySelectorAll("tbody tr")];
  assert.equal(rows[0].querySelector(".scoreboard-team").textContent,"Blue");
  assert.equal(rows[1].querySelector(".scoreboard-team").textContent,"<Green>");
  assert.equal(rows[2].querySelector(".scoreboard-team").textContent,"—");
  assert.equal(table.querySelector("green"),null);
  dom.window.close();
});

test("Arena Royale shows the resolved arena and scoreboard columns without inventing placement", async () => {
  const { w, dom } = await mount({ native: true, arena: true });
  const text = w.document.getElementById("matches").textContent;
  assert.match(text, /Outskirts/);
  assert.match(text, /Arena Royale/);
  assert.match(text, /XP.*Kills.*Damage.*Deaths/);
  assert.doesNotMatch(text, /Split Worlds|Placement|Unlinked/);
  assert.match(w.document.getElementById("medals").textContent, /Top 3 \(Arena Royale\)/);
  assert.ok(w.document.querySelector("#matches a[href*='player.html']"));
  dom.window.close();
});

test("public views include unlinked players without identity labels", async () => {
  const { w, dom, fixtures, player } = await mount({ unlinked: true });
  fixtures.players = { players: [player] };
  const d = w.document;
  for (const selector of ["#matches", "#rankings", "#medals"]) {
    assert.equal(d.querySelector(selector + " .identity-badge"), null, selector);
    assert.doesNotMatch(d.querySelector(selector).textContent, /Unlinked/);
    assert.ok(d.querySelector(selector + " a[href*='player.html']"), selector);
  }
  d.getElementById("search").value = "R";
  d.getElementById("search").dispatchEvent(new w.Event("input"));
  await pause(350);
  assert.ok(d.querySelector("#search-results a[href*='player.html']"));
  assert.doesNotMatch(d.getElementById("search-results").textContent, /Unlinked/);
  dom.window.close();
});

test("public player pages keep statistics without administrator identity labels", async () => {
  for (const unlinked of [true, "duplicate"]) {
    const { w, dom } = await mount({ native: true, page: "player", unlinked });
    assert.equal(w.document.getElementById("identity-notice"), null);
    assert.doesNotMatch(w.document.querySelector("main").textContent, /Unlinked/);
    assert.equal(w.document.getElementById("profile").hidden, false);
    dom.window.close();
  }
});

test("missing scoreboard values stay unknown and names are never interpreted as markup", async () => {
  const { w, dom } = await mount({ xss: true });
  assert.equal(w.document.querySelectorAll("#matches img, #rankings img, #medals img").length, 0);
  assert.match(w.document.getElementById("matches").textContent, /<img src=x/);
  assert.ok([...w.document.querySelectorAll("#matches td")].some(c => c.textContent === "—"));
  dom.window.close();
});

test("mode changes keep medals all-time and refresh discovers new metrics without losing filters", async () => {
  const { w, dom, fixtures, calls } = await mount();
  const d = w.document, mode = fixtures.modes.modes[0].id;
  d.getElementById("mode").value = mode;
  d.getElementById("mode").dispatchEvent(new w.Event("change"));
  await pause();
  fixtures.metrics.metrics.find(m => m.key === "combat.kills").available = true;
  fixtures.modes.modes.push({ id: "season#initial~tdm~unknown", mode: "tdm" });
  d.getElementById("refresh").click(); await pause();
  assert.equal(d.getElementById("mode").value, mode);
  assert.equal([...d.getElementById("metric").options].find(o => o.value === "combat.kills").disabled, false);
  assert.ok([...d.getElementById("mode").options].some(o => o.value === "season#initial~tdm~unknown"));
  assert.ok(calls.filter(c => c.includes("/medals")).every(c => !new URL(c).search));
  assert.ok(calls.some(c => c.includes("/matches?") && new URL(c).searchParams.get("mode") === mode));
  dom.window.close();
});

test("player search returns a direct page link", async () => {
  const { w, dom, fixtures } = await mount();
  const player = Object.values(fixtures).find(v => v.playerId && v.totals);
  fixtures.players = { players: [{ playerId: player.playerId, displayName: player.displayName }] };
  const input = w.document.getElementById("search"); input.value = player.displayName; input.dispatchEvent(new w.Event("input"));
  await pause(350);
  assert.equal(new URL(w.document.querySelector("#search-results a").href).searchParams.get("id"), player.playerId);
  dom.window.close();
});

test("dedicated player page loads from a direct URL with totals, ten-match history and all-time medals", async () => {
  const { w, dom, player, calls } = await mount({ page: "player", native: true, season: "initial" });
  const d = w.document;
  assert.equal(d.getElementById("player-name").textContent, player.displayName);
  assert.equal(d.getElementById("profile").hidden, false);
  assert.match(d.getElementById("player-totals").textContent, /XP1,200/);
  assert.match(d.getElementById("player-totals").textContent, /Deaths0/);
  assert.equal(d.querySelectorAll("#player-matches details").length, 1);
  assert.ok(calls.some(c => c.endsWith("/players/" + player.playerId)));
  assert.ok(calls.some(c => c.endsWith("/players/" + player.playerId + "?season=initial")));
  d.getElementById("period").value = "all"; d.getElementById("period").dispatchEvent(new w.Event("change")); await pause();
  assert.equal(new URL(w.location.href).searchParams.has("season"), false);
  assert.equal(d.getElementById("totals-title").textContent, "All-time totals");
  dom.window.close();
});

test("invalid player ID makes no requests and unknown player shows a clear error", async () => {
  const invalid = await mount({ page: "player", id: "<script>" });
  assert.deepEqual(invalid.calls, []);
  assert.match(invalid.w.document.getElementById("status").textContent, /Choose a player/);
  invalid.dom.window.close();
  const missing = await mount({ page: "player", id: "unknown-player" });
  assert.equal(missing.w.document.getElementById("profile").hidden, true);
  assert.match(missing.w.document.getElementById("status").textContent, /No published stats/);
  missing.dom.window.close();
});

test("unconfigured community preserves the tournament link without API calls", async () => {
  const { w, dom, calls } = await mount({ configured: false });
  assert.deepEqual(calls, ["site-config.json"]);
  assert.equal(w.document.getElementById("refresh").disabled, true);
  assert.ok(w.document.querySelector('a[href="tournaments/super-sweats-koth-2026-10-04/"]'));
  dom.window.close();
});

test("season changes keep the medal counts independent of the selected season", async () => {
  const { w, dom, calls } = await mount();
  const d = w.document, before = d.getElementById("medals").textContent;
  const option = d.createElement("option"); option.value = "next"; option.textContent = "Next season";
  d.getElementById("season").append(option); d.getElementById("season").value = "next";
  d.getElementById("season").dispatchEvent(new w.Event("change")); await pause();
  assert.equal(d.getElementById("medals").textContent, before);
  assert.ok(calls.some(c => c.includes("/matches?") && new URL(c).searchParams.get("season") === "next"));
  assert.ok(calls.filter(c => c.includes("/medals")).every(c => !new URL(c).search));
  dom.window.close();
});

test("a player with no matches in a season still has their name and all-time medals", async () => {
  const { w, dom, fixtures, player } = await mount({ page: "player", native: true });
  const d = w.document;
  fixtures['players/' + player.playerId].totals.medals = { MD_FirstBlood: 5 };
  const original = w.fetch;
  w.fetch = input => {
    const url = new URL(String(input), w.location.href);
    if (url.searchParams.get("season") === "empty") return Promise.resolve({ ok: false, status: 404 });
    return original(input);
  };
  const option = d.createElement("option"); option.value = "empty"; option.textContent = "Empty season";
  d.getElementById("period").append(option); d.getElementById("period").value = "empty";
  d.getElementById("period").dispatchEvent(new w.Event("change")); await pause();
  assert.equal(d.getElementById("player-name").textContent, player.displayName);
  assert.match(d.getElementById("player-medals").textContent, /First Blood5/);
  assert.match(d.getElementById("status").textContent, /No recorded matches for this period/);
  assert.equal(d.getElementById("profile").hidden, true);
  dom.window.close();
});
