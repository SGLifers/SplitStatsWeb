import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { JSDOM } from "jsdom";
import * as model from "../assets/model.js";
import * as leaderboards from "../assets/leaderboards.js";
import { rankedDefinitions } from "../assets/ranked.js";
const pause = (ms = 35) => new Promise(resolve => setTimeout(resolve, ms));
async function mount({ configured = true, native = false, page = "index", id, season, xss = false, matches = 0, unlinked = false, arena = false, royaleWins = false, counters = false, calculated = false, ratios = null, relationships = null, segments = null, weapons = null, playlist = 'global', teams = false, view = "stats", period = "initial", stat = "kills", archiveFail = false, raceFail = false, tournamentFail = false, rankedFail = false, course = "abyss" } = {}) {
  const fixtures = JSON.parse(await readFile(native ? "tests/fixtures/native-api.json" : "tests/fixtures/public-api.json", "utf8"));
  const player = fixtures.players?.players.find(p => p.displayName === "Rénée") || Object.values(fixtures).find(v => v.playerId && v.totals);
  if(ratios)for(const value of Object.values(fixtures))if(value.totals?.totals)value.ratios=structuredClone(ratios);
  if(relationships)for(const value of Object.values(fixtures))if(value.totals?.totals)value.relationships=structuredClone(relationships);
  if(segments)for(const value of Object.values(fixtures))if(value.totals?.totals)value.segments=structuredClone(segments);
  if(weapons)for(const value of Object.values(fixtures))if(value.totals?.totals)value.weaponStats=structuredClone(weapons);
  if(calculated) {
    for(const item of leaderboards.calculatedStats)fixtures.metrics.metrics.push({key:item.live,label:item.label,unit:item.unit,available:true});
    fixtures.leaderboards.rows=[{playerId:player.playerId,displayName:player.displayName,rank:1,value:66.6666666667,numerator:2,denominator:3,coveredMatches:3}];
  }
  if(counters) {
    const metrics=Object.fromEntries(['combat.assists','combat.shots_fired','combat.hits','combat.precision_hits','combat.reloads','portals.fired','portals.placed'].map((key,i)=>[key,i]));
    for(const key of Object.keys(metrics))fixtures.metrics.metrics.push({key,label:model.metricLabel(key),unit:'count',available:true});
    for(const value of Object.values(fixtures)) {
      if(value.totals?.totals) {
        Object.assign(value.totals.totals,metrics);
        for(const key of Object.keys(metrics))value.totals.coverage[key]=1;
      }
      for(const match of value.matches||[]) {
        if(match.metrics)Object.assign(match.metrics,metrics);
        if(match.players?.length) {
          const missing=structuredClone(match.players[0]);missing.displayName='Missing counters';
          Object.assign(match.players[0].metrics,metrics);match.players.push(missing);
        }
      }
    }
  }
  if (royaleWins) {
    fixtures.metrics.metrics.push({key:'royale.wins',label:'Royale wins',unit:'count',available:true});
    fixtures.leaderboards.metric='royale.wins';
    for(const row of fixtures.leaderboards.rows)row.value=row.playerId===player.playerId?1:0;
    for(const value of Object.values(fixtures)) {
      if(value.totals?.totals) {
        value.totals.totals['royale.wins']=value.playerId===player.playerId?1:0;
        value.totals.coverage['royale.wins']=1;
      }
      for(const match of value.matches||[]) {
        match.mode='arena_royale';match.modeLabel='Arena Royale';
        if(match.metrics)match.metrics['royale.wins']=match.displayName===player.displayName?1:0;
        for(const row of match.players||[])row.metrics['royale.wins']=row.playerId===player.playerId?1:0;
      }
    }
  }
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
  if(page==='player'&&playlist!=='global')query.set('playlist',playlist);
  if (page === "index") { query.set("view",view);query.set("period",period);query.set("stat",stat);query.set("course",course); }
  const dom = new JSDOM(await readFile(page + ".html", "utf8"), { url: "https://example.test/SplitStatsWeb/" + (page === "player" ? "player.html?" + query : "?" + query), runScripts: "outside-only" });
  const w = dom.window;
  Object.assign(w, model, leaderboards, {rankedDefinitions});
  w.AbortSignal = globalThis.AbortSignal;
  if (matches) fixtures.matches.matches = Array.from({ length: matches }, (_, i) => ({ ...fixtures.matches.matches[0], id: String(i), sortTime: `2026-11-${String(i + 1).padStart(2, "0")}` }));
  if (xss) {
    fixtures.leaderboards.rows[0].displayName = "<img src=x onerror=alert(1)>";
    fixtures.matches.matches[0].players[0].displayName = "<img src=x onerror=alert(1)>";
    if (fixtures.medals.medals[0]) fixtures.medals.medals[0].leaders[0].displayName = "<img src=x onerror=alert(1)>";
  }
  const calls = [];
  const legacy = JSON.parse(await readFile("data/legacy-leaderboards.json", "utf8"));
  const races = JSON.parse(await readFile("data/race-leaderboards.json", "utf8"));
  const ranked = JSON.parse(await readFile("data/p2p-ranked.json", "utf8"));
  const catalog = JSON.parse(await readFile("data/tournaments/catalog.json", "utf8"));
  const tournament = JSON.parse(await readFile(catalog.tournaments[0].dataUrl, "utf8"));
  w.fetch = async input => {
    const raw = String(input); calls.push(raw);
    const key = raw === "site-config.json" || raw.startsWith("data/") ? raw : decodeURIComponent(new URL(raw).pathname.replace("/v1/stats/", ""));
    let value = key === "data/p2p-ranked.json" ? (rankedFail?null:ranked) : key === "data/tournaments/catalog.json" ? catalog : key === catalog.tournaments[0].dataUrl ? (tournamentFail ? null : tournament) : key === "data/legacy-leaderboards.json" ? (archiveFail ? null : legacy) : key === "data/race-leaderboards.json" ? (raceFail ? null : races) : fixtures[key];
    if (key === "site-config.json" && !configured) value = { apiUrl: "" };
    if(key.startsWith('players/')&&key.endsWith('/matches')&&new URL(raw).searchParams.has('playlist')){
      const list=new URL(raw).searchParams.get('playlist');
      if(segments?.[list])value={...value,matches:segments[list].recent||[]};
    }
    return { ok: !!value, status: value ? 200 : 404, json: async () => structuredClone(value) };
  };
  const moduleCode = async file => (await readFile(file, "utf8")).replace(/^import[\s\S]*?;\r?\n/gm, "").replace(/^export /gm, "");
  w.eval(await moduleCode("assets/weapons.js"));
  w.eval(await moduleCode("assets/view.js"));
  w.eval(await moduleCode("assets/ranked.js"));
  if(page === "player")w.eval(await moduleCode("assets/player-view.js"));
  if(page === "index")w.eval(await moduleCode("assets/tournaments.js"));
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
  const stat=label=>[...d.querySelectorAll('#profile .total-card')].find(e=>e.querySelector('.total-label').textContent===label).querySelector('.total-value').textContent;
  assert.equal(stat('XP'),'1,200');
  assert.equal(stat('Deaths'),'0');
  assert.equal(d.querySelectorAll("#player-matches details").length, 1);
  assert.ok(calls.some(c => c.endsWith("/players/" + player.playerId)));
  assert.ok(calls.some(c => c.endsWith("/players/" + player.playerId + "?season=initial")));
  d.getElementById("period").value = "all"; d.getElementById("period").dispatchEvent(new w.Event("change")); await pause();
  assert.equal(new URL(w.location.href).searchParams.has("season"), false);
  assert.equal(d.getElementById("totals-title").textContent, "Overview");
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
 assert.deepEqual([...d.querySelectorAll('[data-view]')].map(n=>n.textContent),['Ranked','Stats','Races','Matches','Tournaments']);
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
 assert.equal(d.getElementById('coverage-note').textContent,'');
 assert.equal(d.getElementById('board-scope'),null);
 assert.equal(d.querySelectorAll('#rankings a').length,0);
 assert.equal(d.getElementById('mode-filter').hidden,true);
 const source=JSON.parse(await readFile('data/legacy-leaderboards.json','utf8')).boards.find(b=>b.category==='stats'&&b.period==='season_2'&&b.stat==='portal_flank_kills');
 const row=source.rows.find(r=>r.displayName.toLowerCase().includes('cowchaser'));
 d.getElementById('search').value='cowchaser';d.getElementById('search').dispatchEvent(new w.Event('input'));
 assert.equal(d.querySelector('#rankings td').textContent,String(row.rank));
 assert.equal(d.querySelectorAll('#rankings tr').length,1);
 dom.window.close();
});
test('ranked archives switch seasons and P2P loads the supplied snapshot',async()=>{
 const {w,dom,calls}=await mount({view:'ranked',period:'legacy:season_1'});const d=w.document;
 assert.equal(d.querySelectorAll('#rankings tr').length,100);
 assert.match(d.querySelector('#rankings tr').textContent,/3,324/);
 assert.equal([...d.getElementById('season').options].some(o=>o.value==='legacy:all'),false);
 d.getElementById('season').value='initial';d.getElementById('season').dispatchEvent(new w.Event('change'));await pause();
 assert.equal(d.getElementById('coming-soon').hidden,true);
 assert.equal(d.getElementById('board-title').textContent,'Points');
 assert.equal(d.querySelectorAll('#rankings tr').length,42);
 assert.equal(d.getElementById('rankings-panel').hidden,false);
 assert.equal(calls.some(c=>c.includes('/leaderboards')),false);
 dom.window.close();
});
test('races are all-time with no season or gamemode controls and no season requests',async()=>{
 const {w,dom,calls}=await mount({view:'races'});const d=w.document;
 for(const id of ['season-filter','metric-filter','mode-filter'])assert.equal(d.getElementById(id).hidden,true);
 assert.equal(d.getElementById('board-scope'),null);
 assert.equal(d.querySelectorAll('#rankings tr').length,100);
 assert.equal(d.querySelectorAll('#course option').length,30);
 assert.match(d.getElementById('rankings').textContent,/00:24\.83/);
 assert.equal(d.getElementById('coming-soon').hidden,true);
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
 assert.equal(d.getElementById('coming-soon').hidden,true);
 assert.equal(d.getElementById('metric').value,'kills');
 assert.equal([...d.getElementById('metric').options].some(o=>o.value==='deaths'),false);
 dom.window.close();
});

test('Royale wins uses live P2P totals and retains the historical leaderboard',async()=>{
 const {w,dom,calls}=await mount({native:true,royaleWins:true,stat:'royale_wins'});const d=w.document;
 assert.equal(d.getElementById('coming-soon').hidden,true);
 assert.ok(calls.some(url=>url.includes('metric=royale.wins')));
 assert.match(d.getElementById('rankings').textContent,/Rénée/);
 assert.equal(leaderboards.statDefinition('royale_wins').legacy,'royale_wins');
 dom.window.close();
});

test('Royale wins appears in player totals and available match scoreboards',async()=>{
 const {w,dom}=await mount({native:true,page:'player',royaleWins:true});const d=w.document;
 const card=[...d.querySelectorAll('.total-card')].find(e=>e.querySelector('.total-label').textContent==='Royale wins');
 assert.ok(card);assert.equal(card.querySelector('.total-value').textContent,'1');
 assert.match(d.getElementById('player-matches').textContent,/Royale wins/);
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
 assert.equal(d.getElementById('coverage-note').textContent,'');
 assert.match(d.getElementById('matches').textContent,/<Green>/);
 assert.equal(d.querySelector('#matches green'),null);
 assert.equal(d.querySelector('#matches .match-team h3').textContent,'Blue');
 assert.doesNotMatch(d.getElementById('matches').textContent,/Unlinked/);
 assert.ok([...d.querySelectorAll('#matches td')].some(c=>c.textContent==='0'));
 dom.window.close();
});
test('Arena Royale match view retains arena names, metrics and player links',async()=>{
 const {w,dom}=await mount({native:true,view:'matches',arena:true});const d=w.document;
 assert.match(d.getElementById('matches').textContent,/Arena Royale.*Outskirts/);
 assert.doesNotMatch(d.getElementById('matches').textContent,/Split Worlds|Placement/);
 assert.ok(d.querySelector('#matches a[href*="player.html"]'));
 dom.window.close();
});
test('archive remains usable without the live service',async()=>{
 const {w,dom,calls}=await mount({configured:false,period:'legacy:all'});const d=w.document;
 assert.equal(d.querySelectorAll('#rankings tr').length,100);
 assert.deepEqual(calls.sort(),['data/legacy-leaderboards.json','site-config.json']);
 assert.ok(d.querySelector('[data-view="tournaments"]'));
 assert.equal(d.querySelector('a[href="tournaments/super-sweats-koth-2026-10-04/"]'),null);
 dom.window.close();
});
test('player search filters the table without a duplicate result list and escapes names',async()=>{
 const {w,dom,fixtures,calls}=await mount({native:true,xss:true});const d=w.document;
 assert.equal(d.querySelector('#rankings img'),null);
 assert.match(d.getElementById('rankings').textContent,/<img src=x/);
 d.getElementById('search').value=fixtures.leaderboards.rows[0].displayName;d.getElementById('search').dispatchEvent(new w.Event('input'));await pause();
 assert.ok(d.querySelector('#rankings a[href*="player.html"]'));
 assert.equal(d.querySelector('#search-results'),null);
 assert.equal(calls.some(c=>c.includes('/players?')),false);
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
 assert.equal(d.getElementById('season').value,'legacy:season_1');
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

test('race map switching preserves exact times, source ranks and local player search',async()=>{
 const {w,dom,calls}=await mount({view:'races',configured:false});const d=w.document;
 const data=JSON.parse(await readFile('data/race-leaderboards.json','utf8'));
 const course=data.courses.find(c=>c.id==='core');
 d.getElementById('course').value='core';d.getElementById('course').dispatchEvent(new w.Event('change'));await pause();
 assert.equal(d.querySelectorAll('#rankings tr').length,100);
 assert.equal(d.getElementById('board-title').textContent,'Core');
 assert.equal(d.getElementById('value-heading').textContent,'Time');
 assert.equal(d.querySelector('#rankings tr .leaderboard-value').textContent,course.rows[0].time);
 assert.equal(d.querySelector('#rankings a'),null);
 assert.equal(d.getElementById('platform-heading'),null);
 const row=course.rows[36];d.getElementById('search').value=row.displayName;d.getElementById('search').dispatchEvent(new w.Event('input'));
 assert.ok([...d.querySelectorAll('#rankings tr')].some(tr=>tr.firstChild.textContent===String(row.rank)));
 assert.equal(new URL(w.location.href).searchParams.get('course'),'core');
 assert.equal(calls.filter(c=>c==='data/race-leaderboards.json').length,1);
 assert.equal(calls.some(c=>c.includes('/v1/stats/')),false);
 dom.window.close();
});
test('race course URLs restore their selection without a season',async()=>{
 const {w,dom}=await mount({view:'races',course:'zenith'});const d=w.document;
 assert.equal(d.getElementById('course').value,'zenith');
 assert.equal(d.getElementById('board-title').textContent,'Zenith');
 assert.equal(new URL(w.location.href).searchParams.has('period'),false);
 assert.equal(new URL(w.location.href).searchParams.has('stat'),false);
 dom.window.close();
});
test('a race load failure is an error and Refresh retries without inventing results',async()=>{
 const {w,dom}=await mount({view:'races',configured:false,raceFail:true});const d=w.document;
 assert.match(d.getElementById('status').textContent,/Race leaderboards could not be loaded/);
 assert.equal(d.getElementById('coming-soon').hidden,true);
 const original=w.fetch,data=JSON.parse(await readFile('data/race-leaderboards.json','utf8'));
 w.fetch=input=>String(input)==='data/race-leaderboards.json'?Promise.resolve({ok:true,json:async()=>data}):original(input);
 d.getElementById('refresh').click();await pause();
 assert.equal(d.querySelectorAll('#rankings tr').length,100);
 assert.equal(d.getElementById('status').classList.contains('error'),false);
 dom.window.close();
});

test('historical season labels are flat, Platform is removed and source summaries are absent',async()=>{
 const {w,dom}=await mount({period:'legacy:season_2',stat:'portal_flank_kills'});const d=w.document;
 assert.deepEqual([...d.querySelectorAll('#season option')].map(o=>o.textContent),['Season 1 (before P2P)','Season 2 (before P2P)','Season 1 - 2 (before P2P)','P2P']);
 assert.equal(d.querySelector('#season optgroup'),null);
 assert.equal(d.querySelector('#platform-heading'),null);
 assert.equal(d.getElementById('board-scope'),null);
 assert.equal(d.getElementById('coverage-note').textContent,'');
 assert.equal(d.querySelectorAll('#rankings tr:first-child td').length,3);
 d.getElementById('season').value='legacy:all';d.getElementById('season').dispatchEvent(new w.Event('change'));
 d.getElementById('metric').value='kills';d.getElementById('metric').dispatchEvent(new w.Event('change'));await pause();
 assert.match(d.querySelector('#rankings tr').textContent,/231,114/);
 dom.window.close();
});
test('race descriptions are removed and the spreadsheet escape is absent from displayed names',async()=>{
 const {w,dom}=await mount({view:'races',course:'academy'});const d=w.document;
 assert.equal(d.getElementById('coverage-note').textContent,'');
 d.getElementById('search').value='@TV';d.getElementById('search').dispatchEvent(new w.Event('input'));
 assert.match(d.getElementById('rankings').textContent,/@TV/);
 assert.doesNotMatch(d.getElementById('rankings').textContent,/'@TV/);
 dom.window.close();
});

test('historical menus omit unsupported stats and stale URLs fall back to an available stat',async()=>{
 const {w,dom}=await mount({period:'legacy:all',stat:'deaths',native:true});const d=w.document;
 for(const period of ['legacy:season_1','legacy:season_2','legacy:all']){
  d.getElementById('season').value=period;d.getElementById('season').dispatchEvent(new w.Event('change'));await pause();
  const values=[...d.querySelectorAll('#metric option')].map(o=>o.value);
  assert.deepEqual(values,['kills','royale_wins','mvps','portal_flank_kills','portal_kills','through_portal_kills','teabags']);
  assert.equal(d.getElementById('metric').value,'kills');
  assert.equal(d.getElementById('coming-soon').hidden,true);
 }
 d.getElementById('season').value='initial';d.getElementById('season').dispatchEvent(new w.Event('change'));await pause();
 assert.ok([...d.querySelectorAll('#metric option')].some(o=>o.value==='deaths'));
 dom.window.close();
});
test('leaderboard chrome omits the footer, historical snapshots and coverage column',async()=>{
 for(const options of [{native:true},{period:'legacy:season_2'},{view:'races'}]){
  const {w,dom}=await mount(options);const d=w.document;
  assert.equal(d.querySelector('footer'),null);
  assert.equal(d.getElementById('coverage-heading'),null);
  assert.equal(d.querySelector('.mobile-coverage'),null);
  assert.equal(d.querySelectorAll('#rankings tr:first-child td').length,3);
  assert.doesNotMatch(d.querySelector('main').textContent,/Snapshot Sep|Recorded P2P community matches only|Coverage shows matches/);
  if(options.period||options.view==='races')assert.equal(d.getElementById('board-updated').textContent,'');
  dom.window.close();
 }
});
test('Ranked omits the unavailable combined season and corrects its old URL',async()=>{
 const {w,dom}=await mount({view:'ranked',period:'legacy:all'});const d=w.document;
 assert.deepEqual([...d.querySelectorAll('#season option')].map(o=>o.textContent),['Season 1 (before P2P)','Season 2 (before P2P)','P2P']);
 assert.equal(d.getElementById('season').value,'legacy:season_2');
 assert.equal(d.querySelectorAll('#rankings tr').length,99);
 dom.window.close();
});


test('match summary uses UTC, authoritative results and a single-open grouped scoreboard without medals',async()=>{
 const {w,dom,fixtures}=await mount({native:true,view:'matches'});const d=w.document;
 const match={...fixtures.matches.matches[0],clockStatus:'verified',endedAt:'2026-11-29T01:15:00-08:00',playerCount:7,
 result:{scores:[{name:'Alpha',value:3},{name:'Bravo',value:1}],scoreKind:'round_wins',winner:'Alpha',endedReason:'Experience.OutcomeReason.Takedown.TeamWipe'}};
 w.renderMatches(d.getElementById('matches'),[match,{...match,id:'second'}]);
 assert.deepEqual([...d.querySelectorAll('.match-list-head span')].map(n=>n.textContent),['Mode','Map','Score','Winner','Ended','Players','Date (UTC)']);
 assert.equal(w.updatedAt('2026-11-29T01:15:00-08:00'),'Updated 2026-11-29 09:15 UTC');
 const rows=d.querySelectorAll('#matches .match-row');
 assert.equal(rows[0].children[6].textContent,'2026-11-29 09:15');
 assert.doesNotMatch(rows[0].textContent,/UTC/);
 assert.equal(d.getElementById('board-updated').parentNode,d.getElementById('refresh').parentNode);
 assert.equal(d.querySelector('.board-heading #board-updated'),null);
 assert.deepEqual([...rows[0].children].slice(2,6).map(n=>n.textContent),['3 – 1','Alpha','Team wipe','7']);
 assert.equal(rows[0].children[2].title,'Rounds won');
 assert.equal(d.querySelectorAll('#matches details[open]').length,0);
 rows[0].click();assert.equal(d.querySelectorAll('#matches details[open]').length,1);
 rows[1].click();assert.equal(d.querySelectorAll('#matches details[open]').length,1);
 assert.equal(rows[0].parentNode.open,false);
 assert.doesNotMatch(d.getElementById('matches').textContent,/Scoreboard captured|Medals|Recorded/);
 assert.equal(d.querySelector('#matches .match-row strong'),null);
 const unknown={...match,result:undefined,clockStatus:'unverified',receivedAt:'2026-11-29T00:10:00+00:00'};
 w.renderMatches(d.getElementById('matches'),[unknown]);
 const cells=d.querySelector('.match-row').children;
 assert.equal(cells[6].textContent,'2026-11-29 00:10');assert.match(cells[6].title,/receipt/);
 assert.equal(cells[2].textContent,'—');assert.equal(cells[3].textContent,'—');assert.equal(cells[4].textContent,'—');
 dom.window.close();
});


test('multi-round matches display each round separately from the overall series result',async()=>{
 const {w,dom,fixtures}=await mount({native:true,view:'matches'});const d=w.document;
 const match={...fixtures.matches.matches[0],mode:'takedown_classic',modeLabel:'Takedown Classic',result:{
  winner:'Alpha',scoreKind:'round_wins',scores:[{name:'Alpha',value:3},{name:'Bravo',value:0}],
  rounds:[[7,4],[8,2],[12,6]].map((points,i)=>({ordinal:i+1,winner:'Alpha',draw:false,
    endedReason:'Experience.OutcomeReason.Takedown.TeamWipe',scores:points.map((value,j)=>({name:j?'Bravo':'Alpha',value}))}))}};
 w.renderMatches(d.getElementById('matches'),[match]);
 assert.equal(d.querySelector('.match-row').children[2].textContent,'3 – 0');
 assert.deepEqual([...d.querySelectorAll('.match-rounds tbody tr')].map(tr=>[...tr.children].map(c=>c.textContent)),
  [['1','Alpha','7 – 4','Team wipe'],['2','Alpha','8 – 2','Team wipe'],['3','Alpha','12 – 6','Team wipe']]);
 assert.match(d.querySelector('.match-rounds tbody tr td:nth-child(3)').title,/Alpha: 7/);
 match.result.rounds[0].winner='<img src=x onerror=alert(1)>';
 w.renderMatches(d.getElementById('matches'),[match]);assert.equal(d.querySelector('.match-rounds img'),null);
 delete match.result.rounds;w.renderMatches(d.getElementById('matches'),[match]);assert.equal(d.querySelector('.match-rounds'),null);
 dom.window.close();
});

test('Tournaments preserves all six KOTH matches, videos, four scoreboards and two roster fallbacks independently of the stats service', async()=>{
 const {w,dom}=await mount({view:'tournaments',configured:false});const d=w.document;
 const data=JSON.parse(await readFile('data/tournaments/super-sweats-koth-2026-10-04.json','utf8'));
 assert.equal(d.getElementById('tournaments-panel').hidden,false);
 assert.equal(d.getElementById('leaderboard-filters').hidden,false);
 assert.equal(d.getElementById('tournament-filter').hidden,false);
 for(const id of ['season-filter','metric-filter','mode-filter','search-filter','course-filter'])assert.equal(d.getElementById(id).hidden,true);
 assert.equal(d.querySelector('[data-view="tournaments"]').getAttribute('aria-current'),'page');
 assert.equal(d.getElementById('tournament').selectedOptions[0].textContent,'Super Sweats KOTH');
 assert.equal(d.getElementById('tournament').options.length,1);
 assert.equal(d.querySelector('.leaderboard-sidebar select, .leaderboard-sidebar [data-tournament]'),null);
 assert.equal(d.getElementById('board-title').textContent,'Super Sweats KOTH');
 assert.equal(d.querySelectorAll('.event-match').length,6);
 assert.equal(d.querySelectorAll('.event-team tbody tr').length,32);
 assert.equal(d.querySelectorAll('.event-roster span').length,16);
 for(const [index,match] of data.matches.entries()) {
   const cells=d.querySelectorAll('.event-match-toggle')[index].children;
   assert.equal(cells[0].textContent,'Match '+match.Match);
   assert.equal(cells[1].textContent,match.Map);
   assert.equal(cells[2].textContent,`${match['Team 0']} – ${match['Team 1']}`);
 }
 const boards=[...d.querySelectorAll('.event-team tbody tr')].map(row=>[...row.children].map(cell=>cell.textContent));
 assert.deepEqual(boards.map(row=>JSON.stringify(row)).sort(),data.scoreboards.map(row=>JSON.stringify(['Player','XP','Kills','Damage','Deaths','Hill Time'].map(key=>key==='Player'?row[key]:new Intl.NumberFormat('en-US').format(row[key])))).sort());
 const videos=[...d.querySelectorAll('.event-video')];assert.equal(videos.length,6);
 assert.equal(videos[5].href,'https://youtu.be/Qm6CxRWx9nQ?t=3716');
 const buttons=d.querySelectorAll('.event-match-toggle');buttons[0].click();assert.equal(buttons[0].getAttribute('aria-expanded'),'true');
 buttons[3].click();assert.equal(buttons[0].getAttribute('aria-expanded'),'false');assert.equal(buttons[3].getAttribute('aria-expanded'),'true');
 assert.equal(d.querySelectorAll('.event-match-detail:not([hidden]) .event-roster span').length,8);
 buttons[3].click();assert.equal(d.querySelectorAll('.event-match-detail:not([hidden])').length,0);
 const url=new URL(w.location.href);assert.equal(url.searchParams.get('view'),'tournaments');assert.equal(url.searchParams.has('period'),false);
 dom.window.close();
});

test('tournament medals preserve archive totals in Players, Teams and Matches breakdowns',async()=>{
 const {w,dom}=await mount({view:'tournaments'});const d=w.document;
 const data=JSON.parse(await readFile('data/tournaments/super-sweats-koth-2026-10-04.json','utf8'));
 for(const [kind,heading] of [['player','Top player'],['team','Top team'],['match','Top match']]) {
   d.querySelector(`[data-breakdown="${kind}"]`).click();
   assert.equal(d.querySelector(`[data-breakdown="${kind}"]`).getAttribute('aria-pressed'),'true');
   assert.equal(d.querySelector('.event-medal-head').children[1].textContent,heading);
   for(const summary of d.querySelectorAll('.event-medal-summary')) {
     const [medal,,count]=[...summary.children].map(n=>n.textContent);
     assert.equal(count,new Intl.NumberFormat('en-US').format(data.players.reduce((sum,row)=>sum+Number(row[medal]||0),0)));
   }
 }
 d.querySelector('.event-medal-summary').click();assert.equal(d.querySelectorAll('.event-medal[open]').length,1);
 dom.window.close();
});

test('leaving Tournaments restores unchanged community Stats and Matches controls',async()=>{
 const {w,dom}=await mount({native:true,view:'tournaments'});const d=w.document;
 d.querySelector('[data-view="stats"]').click();await pause();
 assert.equal(d.getElementById('leaderboard-filters').hidden,false);assert.equal(d.getElementById('tournament-filter').hidden,true);
 assert.equal(d.getElementById('season').value,'initial');assert.match(d.getElementById('rankings').textContent,/Rénée/);
 d.querySelector('[data-view="matches"]').click();await pause();
 assert.equal(d.getElementById('tournaments-panel').hidden,true);assert.equal(d.getElementById('matches-panel').hidden,false);
 assert.equal(new URL(w.location.href).searchParams.has('tournament'),false);
 dom.window.close();
});

test('failed tournament data can be retried with Refresh without an empty-success page',async()=>{
 const {w,dom}=await mount({view:'tournaments',tournamentFail:true});const d=w.document;
 assert.match(d.getElementById('status').textContent,/Tournament results could not be loaded/);assert.equal(d.getElementById('tournaments-panel').hidden,true);
 const data=JSON.parse(await readFile('data/tournaments/super-sweats-koth-2026-10-04.json','utf8')),original=w.fetch;
 w.fetch=async input=>String(input)==='data/tournaments/super-sweats-koth-2026-10-04.json'?{ok:true,json:async()=>structuredClone(data)}:original(input);
 d.getElementById('refresh').click();await pause();
 assert.equal(d.getElementById('status').textContent,'');assert.equal(d.querySelectorAll('.event-match').length,6);
 dom.window.close();
});


test('a late tournament request cannot replace a subsequently selected community match view',async()=>{
 const {w,dom}=await mount({native:true});const d=w.document,original=w.fetch;
 let release;const pending=new Promise(resolve=>{release=resolve;});
 w.fetch=input=>String(input)==='data/tournaments/catalog.json'?pending:original(input);
 d.querySelector('[data-view="tournaments"]').click();
 d.querySelector('[data-view="matches"]').click();await pause();
 release(await original('data/tournaments/catalog.json'));await pause();
 assert.equal(d.getElementById('matches-panel').hidden,false);
 assert.equal(d.getElementById('tournaments-panel').hidden,true);
 assert.equal(d.getElementById('board-title').textContent,'Latest 10 matches');
 dom.window.close();
});


test('P2P Ranked offers all four supplied boards without requiring the community service',async()=>{
 const {w,dom,calls}=await mount({view:'ranked',configured:false});const d=w.document;
 assert.deepEqual([...d.getElementById('metric').options].map(o=>o.textContent),['Points','Teams','Duels','FFA']);
 const snapshot=JSON.parse(await readFile('data/p2p-ranked.json','utf8'));
 for(const board of snapshot.boards) {
   d.getElementById('metric').value=board.id;d.getElementById('metric').dispatchEvent(new w.Event('change'));await pause();
   assert.deepEqual([...d.querySelectorAll('#rankings tr')].map(row=>[...row.children].map(cell=>cell.textContent)),board.rows.filter(row=>!model.matchOnlyName(row.displayName)).map(row=>[String(row.rank),row.displayName,new Intl.NumberFormat('en-US').format(row.value)]));
   assert.equal(new URL(w.location.href).searchParams.get('stat'),board.id);
 }
 assert.equal(d.querySelectorAll('#rankings a').length,1);
 assert.equal(calls.some(c=>c.includes('/leaderboards')),false);
 assert.equal(d.getElementById('mode-filter').hidden,true);
 dom.window.close();
});

test('ranked direct links, search and season switching preserve source ranks and signed values',async()=>{
 const {w,dom}=await mount({view:'ranked',stat:'duels'});const d=w.document;
 assert.equal(d.getElementById('metric').value,'duels');
 d.getElementById('search').value='gingy';d.getElementById('search').dispatchEvent(new w.Event('input'));
 assert.deepEqual([...d.querySelector('#rankings tr').children].map(c=>c.textContent),['24','Gingy','-628']);
 d.getElementById('season').value='legacy:season_2';d.getElementById('season').dispatchEvent(new w.Event('change'));await pause();
 assert.equal(d.getElementById('metric').options.length,1);assert.equal(d.querySelectorAll('#rankings tr').length,99);
 d.getElementById('season').value='initial';d.getElementById('season').dispatchEvent(new w.Event('change'));await pause();
 assert.equal(d.getElementById('metric').value,'duels');assert.equal(d.querySelectorAll('#rankings tr').length,24);
 d.getElementById('refresh').click();await pause();assert.equal(d.querySelectorAll('#rankings tr').length,24);
 dom.window.close();
});

test('a failed ranked snapshot is an error and Refresh retries without fabricating rows',async()=>{
 const {w,dom}=await mount({view:'ranked',rankedFail:true});const d=w.document;
 assert.match(d.getElementById('status').textContent,/P2P ranked results could not be loaded/);
 assert.equal(d.querySelectorAll('#rankings tr').length,0);assert.equal(d.getElementById('coming-soon').hidden,true);
 const data=JSON.parse(await readFile('data/p2p-ranked.json','utf8')),original=w.fetch;
 w.fetch=async input=>String(input)==='data/p2p-ranked.json'?{ok:true,json:async()=>structuredClone(data)}:original(input);
 d.getElementById('refresh').click();await pause();assert.equal(d.querySelectorAll('#rankings tr').length,42);
 dom.window.close();
});


test('reviewed ranked identities link to the same player ID while skipped names remain plain text',async()=>{
 const {w,dom}=await mount({view:'ranked'});const d=w.document;
 const snapshot=JSON.parse(await readFile('data/p2p-ranked.json','utf8'));
 const points=snapshot.boards.find(board=>board.id==='points').rows.filter(row=>!model.matchOnlyName(row.displayName));
 const rows=[...d.querySelectorAll('#rankings tr')];
 for(const [i,row] of points.entries()) {
   const link=rows[i].querySelector('a');
   if(row.playerId) {assert.ok(link);assert.equal(new URL(link.href).searchParams.get('id'),row.playerId);}
   else assert.equal(link,null);
 }
 assert.ok(rows[31].querySelector('a'));assert.equal(rows[34].querySelector('a'),null);
 assert.equal(rows[8].querySelector('a'),null);assert.equal(rows[23].querySelector('a'),null);assert.doesNotMatch(d.getElementById('rankings').textContent,/Ace 1/);
 dom.window.close();
});

test('player pages show only the supplied P2P ranked scores for their reviewed identity',async()=>{
 const snapshot=JSON.parse(await readFile('data/p2p-ranked.json','utf8'));
 const member=snapshot.boards[0].rows[0];
 const {w,dom}=await mount({page:'player',id:member.playerId});const d=w.document;
 assert.equal(d.getElementById('ranked-profile').hidden,false);
 assert.equal(d.getElementById('player-name').textContent,member.displayName);
 assert.equal(d.querySelectorAll('#player-ranked .total-card').length,4);
 assert.match(d.getElementById('player-ranked').textContent,/Points848,532Rank 1/);
 assert.match(d.getElementById('player-ranked').textContent,/FFA6,941Rank 1/);
 assert.equal(d.getElementById('ranked-title').textContent,'Ranked · P2P');
 dom.window.close();
});


test('placeholder match rows stay visible without links and are absent from ranked searches',async()=>{
 const {w,dom,fixtures}=await mount({native:true,view:'matches'});const d=w.document;
 const match=structuredClone(fixtures.matches.matches[0]);match.players[0].displayName='Player 268';
 w.renderMatches(d.getElementById('matches'),[match]);
 const row=[...d.querySelectorAll('#matches td')].find(cell=>cell.textContent==='Player 268');assert.ok(row);assert.equal(row.querySelector('a'),null);
 d.querySelector('[data-view="ranked"]').click();await pause();
 d.getElementById('search').value='Ace 1';d.getElementById('search').dispatchEvent(new w.Event('input'));
 assert.doesNotMatch(d.getElementById('rankings').textContent,/Ace 1/);dom.window.close();
});

test('native counters appear in P2P rankings, profile totals and match scoreboards with missing distinct from zero',async()=>{
 const keys=['assists','shots_fired','hits','precision_hits','reloads','portals_fired','portals_placed'];
 for(const stat of keys) {
  const {w,dom,calls}=await mount({native:true,counters:true,stat});
  assert.equal(w.document.getElementById('coming-soon').hidden,true);
  assert.ok(calls.some(url=>url.includes('metric='+leaderboards.statDefinition(stat).live)));
  assert.equal(leaderboards.statDefinition(stat).legacy,undefined);
  dom.window.close();
 }
 const {w,dom}=await mount({native:true,counters:true,page:'player'});const d=w.document;
 const card=[...d.querySelectorAll('.total-card')].find(e=>e.querySelector('.total-label').textContent==='Assists');
 assert.equal(card.querySelector('.total-value').textContent,'0');
 const board=d.querySelector('#player-matches .scoreboard-table');
 assert.ok(board);assert.match(board.textContent,/Shots fired/);assert.match(board.textContent,/Precision hits/);
 assert.match(board.textContent,/Portals fired/);assert.match(board.textContent,/Portals placed/);
 dom.window.close();
 const matchView=await mount({native:true,counters:true,view:'matches'});
 assert.match(matchView.w.document.getElementById('matches').textContent,/—/);
 matchView.dom.window.close();
});

test('player ratios show independently matched full-history inputs and the refresh time beside its button',async()=>{
 const ratios={kdr:{numerator:30,denominator:10,coveredMatches:12},kda:{numerator:6,denominator:2,coveredMatches:1},shotAccuracy:{numerator:2,denominator:5,coveredMatches:2},headshotAccuracy:{numerator:1,denominator:5,coveredMatches:2}};
 const {w,dom}=await mount({native:true,page:'player',ratios});const d=w.document;
 for(const [key,value]of Object.entries({kdr:'3.00',kda:'3.00',shotAccuracy:'40.0%',headshotAccuracy:'20.0%'}))assert.equal(d.querySelector(`[data-ratio="${key}"] .ratio-value`).textContent,value);
 assert.match(d.querySelector('[data-ratio="kda"]').textContent,/1 matched match/);
 assert.equal(d.getElementById('updated').parentNode,d.getElementById('refresh').parentNode);
 assert.deepEqual([...d.querySelectorAll('.profile-stat-group h3')].map(n=>n.textContent),['Weapons & portals','Match averages & activity']);
 dom.window.close();
 const missing=await mount({native:true,page:'player'});
 assert.ok([...missing.w.document.querySelectorAll('.ratio-value')].every(n=>n.textContent==='—'));
 missing.dom.window.close();
});

test('personal medals are an accessible searchable sortable table with safe labels',async()=>{
 const {w,dom}=await mount({native:true,page:'player'});const d=w.document;
 const target=d.getElementById('player-medals');
 w.renderPersonalMedals(target,{MD_FirstBlood:5,MD_RevengeKill:2,'<img src=x onerror=alert(1)>':1});
 assert.ok(target.querySelector('table caption'));assert.equal(target.querySelectorAll('tbody tr').length,3);
 assert.equal(target.querySelector('th:last-child').getAttribute('aria-sort'),'descending');
 assert.equal(target.querySelector('tbody tr td:last-child').textContent,'5');
 assert.equal(target.querySelector('img'),null);
 target.querySelector('th:last-child button').click();assert.equal(target.querySelector('tbody tr td:last-child').textContent,'1');
 const search=target.querySelector('input[type=search]');search.value='first';search.dispatchEvent(new w.Event('input'));
 assert.equal(target.querySelectorAll('tbody tr').length,1);assert.match(target.querySelector('tbody').textContent,/First Blood5/);
 search.value='no match';search.dispatchEvent(new w.Event('input'));assert.equal(target.querySelector('.empty').hidden,false);
 dom.window.close();
});

test('game-style playlist navigation uses scoped full-history totals, medals and recent matches',async()=>{
 const segment=(name,kills,xp)=>({totals:{totals:{'matches':1,'combat.kills':kills,'combat.deaths':1,'royale.wins':0,'medals.total':2},coverage:{matches:1,'combat.kills':1,'combat.deaths':1,'royale.wins':1,'medals.total':1},medals:{MD_Hangman_Top3:2}},ratios:{kdr:{numerator:kills,denominator:1,coveredMatches:1}},matchCount:1,recent:[{id:name,mode:name,map:'Abyss',sortTime:'2026-12-01',metrics:{'experience.xp':xp}}]});
 const segments={arena:segment('tdm',8,100),arena_royale:segment('arena_royale',2,2000)};
 const {w,dom}=await mount({native:true,page:'player',segments,playlist:'arena_royale'});const d=w.document;
 const stat=label=>[...d.querySelectorAll('#player-totals .total-card')].find(e=>e.querySelector('.total-label').textContent===label).querySelector('.total-value').textContent;
 assert.equal(d.querySelector('[data-playlist="arena_royale"]').getAttribute('aria-pressed'),'true');
 assert.equal(stat('Kills'),'2');assert.equal(stat('Wins'),'0');assert.equal(stat('Top 3'),'2');assert.match(d.getElementById('player-matches').textContent,/Arena Royale/);
 assert.match(d.getElementById('player-medals').textContent,/Top 3/);
 d.querySelector('[data-playlist="arena"]').click();await pause();
 assert.equal(stat('Kills'),'8');assert.equal(stat('Wins'),'—');assert.equal(new URL(w.location.href).searchParams.get('playlist'),'arena');
 assert.match(d.getElementById('xp-average-label').textContent,/100 XP/);
 assert.equal(d.querySelectorAll('.performance-ring').length,2);
 d.querySelector('[data-playlist="global"]').click();await pause();assert.equal(new URL(w.location.href).searchParams.has('playlist'),false);
 dom.window.close();
});

test('XP chart distinguishes missing from zero, averages known XP and opens its match',async()=>{
 const {w,dom}=await mount({native:true,page:'player'});const d=w.document,clicked=[];
 const matches=[{id:'new',mode:'tdm',map:'Core',metrics:{'experience.xp':100}},{id:'middle',mode:'tdm',map:'Core',metrics:{'experience.xp':0}},{id:'old',mode:'tdm',map:'Core',metrics:{}}];
 w.renderPlayerXP(d.getElementById('player-xp-chart'),d.getElementById('xp-average-label'),matches,id=>clicked.push(id));
 assert.equal(d.querySelectorAll('.xp-column').length,3);assert.equal(d.querySelectorAll('.xp-unknown').length,1);
 assert.equal(d.getElementById('xp-average-label').textContent,'Average 50 XP');
 assert.deepEqual([...d.querySelectorAll('.xp-value')].map(n=>n.textContent),['—','0','100']);
 d.querySelector('.xp-column').click();assert.deepEqual(clicked,['old']);
 assert.equal(d.querySelector('.xp-average').style.bottom,'87px');dom.window.close();
});

test('calculated leaderboards group all profile formulas separately from raw stats and preserve filters',async()=>{
 const {w,dom,calls}=await mount({native:true,calculated:true,stat:'winRate'});const d=w.document;
 assert.deepEqual([...d.querySelectorAll('#metric optgroup')].map(n=>n.label),['Raw Stats','Calculated Stats','Medals']);
 const keys=[...d.querySelector('#metric optgroup[label="Calculated Stats"]').children].map(n=>n.value);
 for(const key of ['kdr','kda','winRate','shotAccuracy','headshotAccuracy','portalAccuracy','avgKills','avgDeaths','avgAssists','avgDamage','avgXP'])assert.ok(keys.includes(key));
 assert.equal(d.getElementById('value-heading').textContent,'Percent');assert.match(d.getElementById('rankings').textContent,/66.7%/);
 assert.match(d.querySelector('#rankings .leaderboard-value').title,/2 \/ 3.*3 matched matches/);
 assert.ok(calls.some(url=>url.includes('metric=calculated.winRate')&&url.includes('season=initial')));
 d.getElementById('metric').value='kdr';d.getElementById('metric').dispatchEvent(new w.Event('change'));await pause();
 assert.equal(d.getElementById('value-heading').textContent,'Ratio');assert.match(d.getElementById('rankings').textContent,/66.67/);
 assert.ok(calls.some(url=>url.includes('metric=calculated.kdr')));
 d.getElementById('metric').value='portalAccuracy';d.getElementById('metric').dispatchEvent(new w.Event('change'));await pause();
 assert.equal(d.getElementById('coming-soon').hidden,true);assert.match(d.getElementById('rankings').textContent,/66.7%/);
 assert.ok(calls.some(url=>url.includes('metric=calculated.portalAccuracy')));
 d.getElementById('season').value='legacy:season_2';d.getElementById('season').dispatchEvent(new w.Event('change'));await pause();
 assert.equal(d.querySelector('#metric optgroup[label="Calculated Stats"]'),null);assert.equal(d.getElementById('metric').value,'kills');
 dom.window.close();
});

test('calculated formatting distinguishes true zero, infinity and unavailable without rounding ranks',()=>{
 const definition=leaderboards.statDefinition('kdr');
 assert.equal(leaderboards.calculatedValue({value:0},definition),'0.00');
 assert.equal(leaderboards.calculatedValue({value:null,valueKind:'infinity'},definition),'∞');
 assert.equal(leaderboards.calculatedValue({value:null},definition),'—');
 assert.equal(leaderboards.calculatedValue({value:0},leaderboards.statDefinition('winRate')),'0.0%');
 assert.equal(leaderboards.calculatedValue({value:150},leaderboards.statDefinition('portalAccuracy')),'150.0%');
 assert.equal(leaderboards.statDefinition('portalAccuracy').formula,'Portals placed ÷ portals fired');
});

test('player performance includes verified win rate and portal accuracy',async()=>{
 const {w,dom}=await mount({native:true,page:'player',ratios:{winRate:{numerator:2,denominator:4,coveredMatches:4},portalAccuracy:{numerator:8,denominator:10,coveredMatches:1}}});
 assert.equal(w.document.querySelector('[data-ratio="winRate"] .ratio-value').textContent,'50.0%');
 assert.equal(w.document.querySelector('[data-ratio="portalAccuracy"] .ratio-value').textContent,'80.0%');
 dom.window.close();
});


test('player matchups show distinct count/rate leaders, samples, ties and safe scoped profile links',async()=>{
 const peer=(id,name,count,matches,tiedCount=0)=>({playerId:id,displayName:name,count,matches,percentage:100*count/matches,tiedCount});
 const relationships={minimumMatches:10,coveredMatches:35,enemy:{byCount:peer('enemy','Frequent opponent',18,30,1),byPercentage:peer('tough','Tough opponent',9,10)},victim:{byCount:peer('victim','<img src=x onerror=alert(1)>',7,9),byPercentage:null},handHolder:{byCount:peer('friend','Team mate',20,35),byPercentage:peer('partner','Winning partner',10,12)}};
 const {w,dom}=await mount({native:true,page:'player',season:'initial',relationships});const d=w.document;
 const target=d.getElementById('player-relationships');assert.equal(target.querySelectorAll('.relationship-card').length,3);
 assert.match(target.textContent,/18 losses/);assert.match(target.textContent,/60.0% · 30 matches against/);assert.match(target.textContent,/90.0%/);
 assert.match(target.textContent,/1 other tied/);assert.match(target.textContent,/Needs 10 qualifying matches/);assert.equal(target.querySelector('img'),null);
 assert.equal(new URL(target.querySelector('a').href).searchParams.get('season'),'initial');
 w.renderPlayerRelationships(target,relationships,'initial','arena');assert.equal(new URL(target.querySelector('a').href).searchParams.get('playlist'),'arena');
 w.renderPlayerRelationships(target,undefined);assert.match(target.textContent,/not available yet/);
 dom.window.close();
});

test('player matchups follow the selected full-history playlist and period',async()=>{
 const empty={minimumMatches:10,enemy:{byCount:null,byPercentage:null},victim:{byCount:null,byPercentage:null},handHolder:{byCount:null,byPercentage:null}};
 const segment={totals:{totals:{},coverage:{},medals:{}},ratios:{},recent:[],matchCount:1,relationships:{...empty,enemy:{byCount:{playerId:'royalePeer',displayName:'Royale rival',count:2,matches:3,percentage:200/3},byPercentage:null}}};
 const {w,dom}=await mount({native:true,page:'player',relationships:empty,segments:{arena_royale:segment},playlist:'arena_royale'});const d=w.document;
 assert.match(d.getElementById('player-relationships').textContent,/Royale rival/);
 d.querySelector('[data-playlist="global"]').click();await pause();assert.doesNotMatch(d.getElementById('player-relationships').textContent,/Royale rival/);
 assert.match(d.getElementById('player-relationships').textContent,/No qualifying losses/);
 dom.window.close();
});


test('player weapon table follows playlist selection and uses playlist-scoped recent requests',async()=>{
 const summary=name=>({profile:'weapon-stats-v1',rows:[{name,matches:1,counts:{shotsFired:10,hits:5},ratios:{shotAccuracy:{numerator:5,denominator:10,coveredMatches:1}}}],omittedItems:0});
 const segment=name=>({totals:{totals:{matches:1},coverage:{matches:1},medals:{}},ratios:{},recent:[],weaponStats:summary(name)});
 const {w,dom,calls}=await mount({native:true,page:'player',weapons:summary('Cadence'),segments:{arena:segment('Pulse'),arena_royale:segment('Blink')}});
 const d=w.document;assert.match(d.getElementById('player-weapons').textContent,/Cadence/);
 d.querySelector('[data-playlist="arena_royale"]').click();await pause();
 assert.match(d.getElementById('player-weapons').textContent,/Blink/);assert.doesNotMatch(d.getElementById('player-weapons').textContent,/Cadence/);
 assert.ok(calls.some(url=>url.includes('/matches?playlist=arena_royale')));
 dom.window.close();
});
