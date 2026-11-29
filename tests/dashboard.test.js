import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { JSDOM } from "jsdom";
import * as model from "../assets/model.js";
import * as leaderboards from "../assets/leaderboards.js";
const pause = (ms = 35) => new Promise(resolve => setTimeout(resolve, ms));
async function mount({ configured = true, native = false, page = "index", id, season, xss = false, matches = 0, unlinked = false, arena = false, teams = false, view = "stats", period = "initial", stat = "kills", archiveFail = false } = {}) {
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
  if (page === "index") { query.set("view",view);query.set("period",period);query.set("stat",stat); }
  const dom = new JSDOM(await readFile(page + ".html", "utf8"), { url: "https://example.test/SplitStatsWeb/" + (page === "player" ? "player.html?" + query : "?" + query), runScripts: "outside-only" });
  const w = dom.window;
  Object.assign(w, model, leaderboards);
  w.AbortSignal = globalThis.AbortSignal;
  if (matches) fixtures.matches.matches = Array.from({ length: matches }, (_, i) => ({ ...fixtures.matches.matches[0], id: String(i), sortTime: `2026-11-${String(i + 1).padStart(2, "0")}` }));
  if (xss) {
    fixtures.leaderboards.rows[0].displayName = "<img src=x onerror=alert(1)>";
    fixtures.matches.matches[0].players[0].displayName = "<img src=x onerror=alert(1)>";
    if (fixtures.medals.medals[0]) fixtures.medals.medals[0].leaders[0].displayName = "<img src=x onerror=alert(1)>";
  }
  const calls = [];
  const legacy = JSON.parse(await readFile("data/legacy-leaderboards.json", "utf8"));
  w.fetch = async input => {
    const raw = String(input); calls.push(raw);
    const key = raw === "site-config.json" || raw === "data/legacy-leaderboards.json" ? raw : decodeURIComponent(new URL(raw).pathname.replace("/v1/stats/", ""));
    let value = key === "data/legacy-leaderboards.json" ? (archiveFail ? null : legacy) : fixtures[key];
    if (key === "site-config.json" && !configured) value = { apiUrl: "" };
    return { ok: !!value, status: value ? 200 : 404, json: async () => structuredClone(value) };
  };
  const moduleCode = async file => (await readFile(file, "utf8")).replace(/^import[\s\S]*?;\r?\n/gm, "").replace(/^export /gm, "");
  w.eval(await moduleCode("assets/view.js"));
  w.eval(await moduleCode(page === "player" ? "assets/player.js" : "assets/stats.js"));
  await pause();
  return { w, dom, calls, fixtures, player };
}

test("public player pages keep statistics without administrator identity labels", async () => {
  for (const unlinked of [true, "duplicate"]) {
    const { w, dom } = await mount({ native: true, page: "player", unlinked });
    assert.equal(w.document.getElementById("identity-notice"), null);
    assert.doesNotMatch(w.document.querySelector("main").textContent, /Unlinked/);
    assert.equal(w.document.getElementById("profile").hidden, false);
    dom.window.close();
  }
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

test('leaderboards use Ranked, Stats, Races and Matches navigation with P2P naming', async()=>{
 const {w,dom}=await mount({native:true});const d=w.document;
 assert.equal(d.querySelector('h1').textContent,'Leaderboards');
 assert.deepEqual([...d.querySelectorAll('[data-view]')].map(n=>n.textContent),['Ranked','Stats','Races','Matches']);
 assert.equal(d.querySelector('[data-view="stats"]').getAttribute('aria-current'),'page');
 assert.equal(d.getElementById('season').selectedOptions[0].textContent,'P2P');
 assert.equal(d.getElementById('rankings-panel').hidden,false);
 assert.match(d.getElementById('rankings').textContent,/Rénée/);
 assert.ok(d.querySelector('#rankings a[href*="player.html"]'));
 dom.window.close();
});
test('pre-P2P stats preserve 100 ranks, snapshot values and names without Discord links',async()=>{
 const {w,dom}=await mount({period:'legacy:season_2',stat:'portal_flank_kills'});const d=w.document;
 assert.equal(d.querySelectorAll('#rankings tr').length,100);
 assert.match(d.getElementById('rankings').textContent,/9,199/);
 assert.match(d.getElementById('coverage-note').textContent,/top 100 only/);
 assert.match(d.getElementById('board-scope').textContent,/Before P2P.*Season 2.*Global top 100/);
 assert.equal(d.querySelectorAll('#rankings a').length,0);
 assert.equal(d.getElementById('mode-filter').hidden,true);
 const source=JSON.parse(await readFile('data/legacy-leaderboards.json','utf8')).boards.find(b=>b.category==='stats'&&b.period==='season_2'&&b.stat==='portal_flank_kills');
 const row=source.rows.find(r=>r.displayName.toLowerCase().includes('cowchaser'));
 d.getElementById('search').value='cowchaser';d.getElementById('search').dispatchEvent(new w.Event('input'));
 assert.equal(d.querySelector('#rankings td').textContent,String(row.rank));
 assert.equal(d.querySelectorAll('#rankings tr').length,1);
 dom.window.close();
});
test('ranked archives switch seasons and P2P is Coming Soon without fabricated ratings',async()=>{
 const {w,dom,calls}=await mount({view:'ranked',period:'legacy:season_1'});const d=w.document;
 assert.equal(d.querySelectorAll('#rankings tr').length,100);
 assert.match(d.querySelector('#rankings tr').textContent,/3,324/);
 assert.equal([...d.getElementById('season').options].some(o=>o.value==='legacy:all'),false);
 d.getElementById('season').value='initial';d.getElementById('season').dispatchEvent(new w.Event('change'));await pause();
 assert.equal(d.getElementById('coming-soon').hidden,false);
 assert.match(d.getElementById('coming-soon-detail').textContent,/Ranked.*P2P/);
 assert.equal(d.getElementById('rankings-panel').hidden,true);
 assert.equal(calls.some(c=>c.includes('/leaderboards')),false);
 dom.window.close();
});
test('races are all-time with no season or gamemode controls and no season requests',async()=>{
 const {w,dom,calls}=await mount({view:'races'});const d=w.document;
 for(const id of ['season-filter','metric-filter','mode-filter'])assert.equal(d.getElementById(id).hidden,true);
 assert.equal(d.getElementById('board-scope').textContent,'All time');
 assert.equal(d.getElementById('coming-soon').hidden,false);
 assert.equal(new URL(w.location.href).searchParams.has('period'),false);
 assert.equal(calls.some(c=>c.includes('/leaderboards')||c.includes('/metrics')),false);
 dom.window.close();
});
test('missing stats show Coming Soon while available zero values remain real zero',async()=>{
 const {w,dom}=await mount({native:true,stat:'royale_wins'});const d=w.document;
 assert.equal(d.getElementById('coming-soon').hidden,false);
 d.getElementById('metric').value='deaths';d.getElementById('metric').dispatchEvent(new w.Event('change'));await pause();
 assert.equal(d.getElementById('coming-soon').hidden,true);
 assert.ok(d.querySelector('#rankings a'));
 d.getElementById('season').value='legacy:season_2';d.getElementById('season').dispatchEvent(new w.Event('change'));await pause();
 assert.equal(d.getElementById('coming-soon').hidden,false);
 assert.match(d.getElementById('coming-soon-detail').textContent,/not included/);
 dom.window.close();
});
test('medals live under Stats with all-time totals and no hidden season filtering',async()=>{
 const {w,dom,calls}=await mount({stat:'medals'});const d=w.document;
 assert.equal(d.getElementById('medals-panel').hidden,false);
 assert.equal(d.getElementById('matches-panel').hidden,true);
 assert.match(d.getElementById('coverage-note').textContent,/all recorded P2P/);
 assert.equal(d.getElementById('mode-filter').hidden,true);
 assert.ok(d.querySelector('#medals .medal-count'));
 assert.ok(calls.filter(c=>c.includes('/medals')).every(c=>!new URL(c).search));
 dom.window.close();
});
test('Matches has latest-ten scoreboards including safe team names and no identity labels',async()=>{
 const {w,dom}=await mount({native:true,view:'matches',matches:12,teams:true,unlinked:true});const d=w.document;
 assert.equal(d.querySelectorAll('#matches details').length,10);
 assert.equal(d.getElementById('rankings-panel').hidden,true);
 assert.equal(d.getElementById('medals-panel').hidden,true);
 assert.match(d.getElementById('matches').textContent,/<Green>/);
 assert.equal(d.querySelector('#matches green'),null);
 assert.equal(d.querySelector('tbody .scoreboard-team').textContent,'Blue');
 assert.doesNotMatch(d.getElementById('matches').textContent,/Unlinked/);
 assert.ok([...d.querySelectorAll('#matches td')].some(c=>c.textContent==='0'));
 dom.window.close();
});
test('Arena Royale match view retains arena names, metrics and player links',async()=>{
 const {w,dom}=await mount({native:true,view:'matches',arena:true});const d=w.document;
 assert.match(d.getElementById('matches').textContent,/Outskirts.*Arena Royale/);
 assert.doesNotMatch(d.getElementById('matches').textContent,/Split Worlds|Placement/);
 assert.ok(d.querySelector('#matches a[href*="player.html"]'));
 dom.window.close();
});
test('archive remains usable without the live service',async()=>{
 const {w,dom,calls}=await mount({configured:false,period:'legacy:all'});const d=w.document;
 assert.equal(d.querySelectorAll('#rankings tr').length,100);
 assert.deepEqual(calls.sort(),['data/legacy-leaderboards.json','site-config.json']);
 assert.ok(d.querySelector('a[href="tournaments/super-sweats-koth-2026-10-04/"]'));
 dom.window.close();
});
test('current player search keeps direct links and escapes names',async()=>{
 const {w,dom,fixtures,player}=await mount({native:true,xss:true});const d=w.document;
 assert.equal(d.querySelector('#rankings img'),null);
 assert.match(d.getElementById('rankings').textContent,/<img src=x/);
 fixtures.players={players:[player]};d.getElementById('search').value='R';d.getElementById('search').dispatchEvent(new w.Event('input'));await pause(350);
 assert.ok(d.querySelector('#search-results a[href*="player.html"]'));
 dom.window.close();
});
test('refresh discovers newly available P2P metrics while preserving mode and statistic',async()=>{
 const {w,dom,fixtures}=await mount({native:true});const d=w.document;
 const mode=fixtures.modes.modes[0].id;d.getElementById('mode').value=mode;d.getElementById('mode').dispatchEvent(new w.Event('change'));await pause();
 fixtures.modes.modes.push({id:'season#initial~tdm~unknown',mode:'tdm'});
 d.getElementById('refresh').click();await pause();
 assert.equal(d.getElementById('mode').value,mode);
 assert.equal(d.getElementById('metric').value,'kills');
 assert.ok([...d.getElementById('mode').options].some(o=>o.value==='season#initial~tdm~unknown'));
 dom.window.close();
});
test('late P2P requests cannot overwrite an archive selected afterward',async()=>{
 const {w,dom}=await mount({native:true});const d=w.document;const original=w.fetch;let release;
 w.fetch=input=>String(input).includes('/leaderboards?')?new Promise(resolve=>{release=async()=>resolve(await original(input));}):original(input);
 d.getElementById('metric').value='deaths';d.getElementById('metric').dispatchEvent(new w.Event('change'));await pause();
 d.getElementById('season').value='legacy:season_1';d.getElementById('season').dispatchEvent(new w.Event('change'));
 d.getElementById('metric').value='kills';d.getElementById('metric').dispatchEvent(new w.Event('change'));await pause();
 await release();await pause();
 assert.equal(d.querySelectorAll('#rankings tr').length,100);
 assert.match(d.getElementById('board-scope').textContent,/Before P2P/);
 dom.window.close();
});
test('archive network errors are shown as errors rather than zero results',async()=>{
 const {w,dom}=await mount({period:'legacy:season_2',archiveFail:true});const d=w.document;
 assert.match(d.getElementById('status').textContent,/archive could not be loaded/);
 assert.equal(d.getElementById('status').classList.contains('error'),true);
 assert.equal(d.querySelectorAll('#rankings tr').length,0);
 dom.window.close();
});

test('Matches opens recorded P2P history when leaving a historical stat board',async()=>{
 const {w,dom}=await mount({native:true,period:'legacy:season_2'});const d=w.document;
 d.querySelector('[data-view="matches"]').click();await pause();
 assert.equal(d.getElementById('season').value,'initial');
 assert.equal([...d.getElementById('season').options].some(o=>o.value.startsWith('legacy:')),false);
 assert.equal(d.getElementById('matches-panel').hidden,false);
 dom.window.close();
});
test('Total medals requests all-time community totals without season or mode filtering',async()=>{
 const {w,dom,calls}=await mount({native:true,stat:'medals.total'});const d=w.document;
 const url=new URL(calls.find(c=>c.includes('/leaderboards?')));
 assert.equal(url.searchParams.has('season'),false);
 assert.equal(url.searchParams.get('mode'),'all');
 assert.equal(d.getElementById('mode-filter').hidden,true);
 assert.match(d.getElementById('coverage-note').textContent,/Independent of season/);
 dom.window.close();
});
test('Refresh retries a failed archive load',async()=>{
 const {w,dom}=await mount({period:'legacy:season_2',archiveFail:true});const d=w.document;
 const original=w.fetch,data=JSON.parse(await readFile('data/legacy-leaderboards.json','utf8'));
 w.fetch=input=>String(input)==='data/legacy-leaderboards.json'?Promise.resolve({ok:true,json:async()=>data}):original(input);
 d.getElementById('refresh').click();await pause();
 assert.equal(d.querySelectorAll('#rankings tr').length,100);
 assert.equal(d.getElementById('status').classList.contains('error'),false);
 dom.window.close();
});
