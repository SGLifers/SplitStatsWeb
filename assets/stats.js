import { metricLabel, number } from "./model.js?v=20261128-teams";
import { el, playerLink, updatedAt, loadService, fetchStats, renderMatches, renderMedals } from "./view.js?v=20261128-teams";

const $ = id => document.getElementById(id);
const state = { root: null, season: null, request: 0, metadataRequest: 0, searchRequest: 0, rows: [], cursor: null };
const api = (path, allTime = false) => fetchStats(state.root, path, allTime ? null : state.season);
function status(text, error = false) { $("status").textContent = text; $("status").classList.toggle("error", error); }
function renderRankings() {
  $("rankings").replaceChildren();
  for (const row of state.rows) {
    const tr = el("tr"), player = el("td"); player.append(playerLink(row, state.season));
    tr.append(el("td", String(row.rank)), player, el("td", number(row.value)), el("td", `${row.coveredMatches}/${row.eligibleMatches} matches`));
    $("rankings").append(tr);
  }
  if (!state.rows.length) { const tr = el("tr"), td = el("td", "No published stats for this selection yet.", "empty"); td.colSpan = 4; tr.append(td); $("rankings").append(tr); }
  $("more").hidden = !state.cursor;
}
async function refresh(append = false) {
  if (!state.root) return;
  const request = ++state.request, mode = $("mode").value, metric = $("metric").value;
  $("refresh").disabled = true;
  status("Loading community stats…");
  const params = new URLSearchParams({ mode, metric });
  if (append && state.cursor) params.set("cursor", state.cursor);
  const calls = [api("leaderboards?" + params)];
  if (!append) calls.push(api("matches?" + new URLSearchParams({ mode })), api("medals", true));
  const results = await Promise.allSettled(calls);
  if (request !== state.request) return;
  const errors = [];
  if (results[0].status === "fulfilled") {
    const result = results[0].value;
    state.rows = append ? state.rows.concat(result.rows) : result.rows;
    state.cursor = result.nextCursor;
  } else {
    if (!append) state.rows = [];
    state.cursor = null;
    errors.push(results[0].reason.message);
  }
  renderRankings();
  $("value-heading").textContent = metricLabel(metric);
  $("ranking-title").textContent = metricLabel(metric) + " · " + $("season").selectedOptions[0].textContent;
  if (!append) {
    if (results[1].status === "fulfilled") { renderMatches($("matches"), results[1].value.matches); $("matches-updated").textContent = updatedAt(results[1].value.computedAt); }
    else { $("matches").replaceChildren(el("p", results[1].reason.message, "empty")); errors.push(results[1].reason.message); }
    if (results[2].status === "fulfilled") { renderMedals($("medals"), results[2].value.medals); $("medals-updated").textContent = updatedAt(results[2].value.computedAt); }
    else { $("medals").replaceChildren(el("p", "Medals could not be loaded. Choose Refresh to try again.", "empty")); errors.push(results[2].reason.message); }
  }
  status(errors.length ? [...new Set(errors)].join(" ") : "", !!errors.length);
  $("refresh").disabled = false;
}
async function loadSeason(preserveFilters = false) {
  const request = ++state.metadataRequest;
  const oldMode = preserveFilters ? $("mode").value : "all", oldMetric = preserveFilters ? $("metric").value : "medals.total";
  state.season = $("season").value;
  state.request++; state.searchRequest++; state.cursor = null;
  $("search-results").replaceChildren();
  $("matches").replaceChildren(el("p", "Loading matches…", "empty"));
  $("refresh").disabled = true;
  try {
    const [metrics, modes] = await Promise.all([api("metrics"), api("modes")]);
    if (request !== state.metadataRequest) return;
    $("metric").replaceChildren();
    for (const metric of metrics.metrics) { const option = el("option", metric.label + (metric.available ? "" : " · not collected")); option.value = metric.key; option.disabled = !metric.available; $("metric").append(option); }
    $("metric").value = metrics.metrics.some(m => m.key === oldMetric && m.available) ? oldMetric : metrics.metrics.find(m => m.available)?.key || "medals.total";
    $("mode").replaceChildren(); const all = el("option", "All modes"); all.value = "all"; $("mode").append(all);
    for (const mode of modes.modes) { const option = el("option", mode.modeLabel || mode.mode); option.value = mode.id; $("mode").append(option); }
    if (oldMode === "all" || modes.modes.some(m => m.id === oldMode)) $("mode").value = oldMode;
    await refresh();
  } catch (error) { if (request === state.metadataRequest) status(error.message, true); }
  finally { if (request === state.metadataRequest) $("refresh").disabled = false; }
}
let searchTimer;
$("search").addEventListener("input", () => {
  clearTimeout(searchTimer);
  const request = ++state.searchRequest, prefix = $("search").value.trim();
  $("search-results").replaceChildren();
  if (!prefix || !state.root) return;
  searchTimer = setTimeout(async () => {
    try {
      const result = await api("players?" + new URLSearchParams({ prefix }));
      if (request !== state.searchRequest) return;
      $("search-results").replaceChildren(...result.players.map(p => playerLink(p, state.season)));
      if (!result.players.length) $("search-results").append(el("span", "No matching players."));
    } catch (error) { if (request === state.searchRequest) status(error.message, true); }
  }, 300);
});
$("refresh").addEventListener("click", () => loadSeason(true));
$("season").addEventListener("change", () => loadSeason());
$("mode").addEventListener("change", () => refresh());
$("metric").addEventListener("change", () => refresh());
$("more").addEventListener("click", () => refresh(true));
async function initialize() {
  try {
    state.root = await loadService();
    if (!state.root) { status("Community stats are not connected yet. Explore the tournament archive below."); $("refresh").disabled = true; return; }
    const result = await api("seasons", true);
    $("season").replaceChildren();
    for (const season of result.seasons) { const option = el("option", season.label); option.value = season.id; $("season").append(option); }
    $("season").value = result.active;
    await loadSeason();
  } catch (error) { status(error.message, true); }
}
initialize();
