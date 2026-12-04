import { loadRanked, rankedDefinitions } from './ranked.js?v=20261204-player-profiles';
import { metricLabel, number, knownTotal, matchOnlyName, ratioValue } from "./model.js?v=20261204-player-profiles";
import { el, updatedAt, loadService, fetchStats, renderMatches, renderPersonalMedals } from "./view.js?v=20261204-player-profiles";

const $ = id => document.getElementById(id);
const query = new URLSearchParams(location.search);
const playerId = query.get("id");
let root, request = 0;
function status(text, error = false) { $("status").textContent = text; $("status").classList.toggle("error", error); }
async function refresh() {
  if (!root) return;
  const current = ++request, season = $("period").value === "all" ? null : $("period").value;
  $("refresh").disabled = true; $("profile").hidden = true;
  $("player-matches").replaceChildren(); $("player-medals").replaceChildren();
  status("Loading player stats…");
  try {
    const path = "players/" + encodeURIComponent(playerId);
    const allTime = await fetchStats(root, path);
    if (current !== request) return;
    $("player-name").textContent = allTime.displayName;
    document.title = allTime.displayName + " · SplitStats";
    renderPersonalMedals($("player-medals"), allTime.totals?.medals);
    let profile, recent;
    try {
      [profile, recent] = await Promise.all([season ? fetchStats(root, path, season) : allTime, fetchStats(root, path + "/matches", season)]);
    } catch (error) {
      if (current !== request) return;
      if (!season || error.status !== 404) throw error;
      renderMatches($("player-matches"), [], true);
      status("No recorded matches for this period.");
      return;
    }
    if (current !== request) return;
    $("player-name").textContent = profile.displayName;
    document.title = profile.displayName + " · SplitStats";
    $("totals-title").textContent = season ? $("period").selectedOptions[0].textContent + " totals" : "All-time totals";
    $("updated").textContent = updatedAt(profile.computedAt);
    $("player-ratios").replaceChildren();
    for(const [key, label, formula, percentage] of [
      ['kdr','KDR','Kills ÷ deaths',false],
      ['kda','KDA','(Kills + assists) ÷ deaths',false],
      ['shotAccuracy','Shot accuracy','Hits ÷ shots fired',true],
      ['headshotAccuracy','Headshot accuracy','Precision hits ÷ shots fired',true],
    ]) {
      const summary=profile.ratios?.[key], covered=summary?.coveredMatches || 0;
      const card=el('div',undefined,'ratio-card');card.dataset.ratio=key;
      card.append(el('div',label,'total-label'),el('div',ratioValue(summary,percentage),'ratio-value'),el('div',formula,'ratio-formula'),el('div',covered?`${number(covered)} matched ${covered===1?'match':'matches'}`:'Not collected yet','ratio-coverage'));
      card.title='Uses only matches with every counter in this formula. Missing counters are never treated as zero.';
      if(summary?.denominator===0&&covered) card.append(el('div',percentage?'No recorded attempts':'Zero recorded deaths','ratio-note'));
      if(percentage&&summary?.denominator>0&&summary.numerator>summary.denominator)card.append(el('div','Native counting can differ by weapon.','ratio-note'));
      $("player-ratios").append(card);
    }
    $("player-totals").replaceChildren();
    for (const [label,keys] of [
      ['Combat',['combat.kills','combat.assists','combat.deaths','combat.damage']],
      ['Weapons & portals',['combat.shots_fired','combat.hits','combat.precision_hits','combat.reloads','portals.fired','portals.placed']],
      ['Activity',['matches','royale.wins','medals.total','experience.xp']],
    ]) {
     const group=el('section',undefined,'profile-stat-group'), totals=el('div',undefined,'totals');group.append(el('h3',label),totals);
     for (const key of keys) {
      const item = el("div", undefined, "total-card");
      const covered = profile.totals?.coverage?.[key] || 0;
      item.append(el("div", metricLabel(key), "total-label"), el("div", number(knownTotal(profile, key)), "total-value"), el("div", covered ? `${number(covered)} covered ${covered === 1 ? "match" : "matches"}` : "Not collected yet", "total-coverage"));
      totals.append(item);
     }
     $("player-totals").append(group);
    }
    renderMatches($("player-matches"), recent.matches, true);
    $("profile").hidden = false;
    status("");
  } catch (error) { if (current === request) status(error.message, true); }
  finally { if (current === request) $("refresh").disabled = false; }
}
$("refresh").addEventListener("click", refresh);
$("period").addEventListener("change", () => {
  const url = new URL(location.href);
  if ($("period").value === "all") url.searchParams.delete("season"); else url.searchParams.set("season", $("period").value);
  history.replaceState(null, "", url);
  refresh();
});
function renderRankedProfile(data) {
  const target=$('player-ranked');target.replaceChildren();
  for(const definition of rankedDefinitions) {
    const rows=data.boards.find(board=>board.id===definition.id)?.rows || [];
    for(const row of rows.filter(row=>row.playerId===playerId && !matchOnlyName(row.displayName))) {
      if($('player-name').textContent==='Player stats') { $('player-name').textContent=row.displayName;document.title=row.displayName+' · SplitStats'; }
      const card=el('div',undefined,'total-card');
      card.append(el('div',definition.label,'total-label'),el('div',number(row.value),'total-value'),el('div',`Rank ${row.rank}`,'total-coverage'));
      target.append(card);
    }
  }
  $('ranked-profile').hidden=!target.children.length;
}
async function initialize() {
  if (!/^[a-zA-Z0-9_-]{1,96}$/.test(playerId || "")) { status("Choose a player from the leaderboards.", true); $("refresh").disabled = true; return; }
  // Ranked data loads independently; a ranking identity may have no matches yet.
  loadRanked().then(renderRankedProfile).catch(()=>{});
  try {
    root = await loadService();
    if (!root) { status("Community stats are not connected yet."); $("refresh").disabled = true; return; }
    const result = await fetchStats(root, "seasons");
    for (const season of result.seasons) { const option = el("option", season.id === "initial" ? "P2P" : season.label); option.value = season.id; $("period").append(option); }
    const selected = query.get("season");
    if (result.seasons.some(s => s.id === selected)) $("period").value = selected;
    await refresh();
  } catch (error) { status(error.message, true); }
}
initialize();
