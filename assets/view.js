import { metricLabel, number, recentMatches, mapLabel, modeLabel, medalLabel, sortedMedals, serviceRoot } from "./model.js";

export function el(tag, text, cls) {
  const node = document.createElement(tag);
  if (text !== undefined) node.textContent = text;
  if (cls) node.className = cls;
  return node;
}
export function playerLink(player, season = null) {
  let label = el("span", player.displayName);
  if (/^[a-zA-Z0-9_-]{1,96}$/.test(player.playerId || "")) {
    label = el("a", player.displayName, "player-link");
    const query = new URLSearchParams({ id: player.playerId });
    if (season) query.set("season", season);
    label.href = "player.html?" + query;
  }
  if (player.identityStatus !== "unlinked") return label;
  const group = el("span", undefined, "player-identity");
  const badge = el("span", "Unlinked", "identity-badge");
  badge.title = "Game-name statistics; no verified Discord link.";
  group.append(label, badge);
  return group;
}
export function updatedAt(value) {
  return value && Number.isFinite(Date.parse(value)) ? "Updated " + new Date(value).toLocaleString() : "";
}
export async function loadService() {
  const response = await fetch("site-config.json", { cache: "no-store", credentials: "omit" });
  if (!response.ok) throw new Error("Dashboard configuration could not be loaded.");
  return serviceRoot((await response.json()).apiUrl);
}
export async function fetchStats(root, path, season = null) {
  const url = new URL("v1/stats/" + path, root);
  if (season) url.searchParams.set("season", season);
  const response = await fetch(url, { credentials: "omit", redirect: "error", signal: AbortSignal.timeout(15000) });
  if (!response.ok) {
    const error = new Error(response.status === 404 ? "No published stats for this selection yet." : response.status === 403 || response.status === 503 ? "Community stats are temporarily unavailable." : "Stats could not be loaded. Please try again.");
    error.status = response.status;
    throw error;
  }
  return response.json();
}
export function renderMatches(target, values, personal = false) {
  target.replaceChildren();
  if (!values.length) { target.append(el("p", "No recent matches.", "empty")); return; }
  recentMatches(values).forEach((match, index) => {
    const details = el("details", undefined, "match-item");
    details.open = index === 0;
    const summary = el("summary", undefined, "match-row");
    const heading = el("span", undefined, "match-heading");
    heading.append(el("strong", mapLabel(match.map)), el("span", match.modeLabel || modeLabel(match.mode), "subtle"));
    const players = match.players || (match.metrics ? [{ displayName: match.displayName, identityStatus: match.identityStatus, metrics: match.metrics, medals: match.medals }] : []);
    const date = match.clockStatus === "verified" ? match.endedAt : match.receivedAt;
    const recorded = el("span", date && Number.isFinite(Date.parse(date)) ? (match.clockStatus === "verified" ? "" : "Recorded ") + new Date(date).toLocaleString() : "Game time unverified", "match-date");
    recorded.title = match.clockStatus === "verified" ? "Verified game time" : "Game timestamp is unverified; receipt time is shown.";
    summary.append(heading, el("span", personal ? "Your stats" : `${players.length} ${players.length === 1 ? "player" : "players"}`, "match-players"), recorded);
    details.append(summary);
    const body = el("div", undefined, "match-detail");
    if (match.scoreboard) body.append(el("p", `Scoreboard captured · ${match.scoreboard.coveredPlayers} human rows matched to game-log participants.`));
    else body.append(el("p", "Game-log stats · Missing scoreboard values are shown as —."));
    if (match.scoreboard?.unmappedColumns?.length) body.append(el("p", "Unmapped columns: " + match.scoreboard.unmappedColumns.join(", ") + ". Excluded from totals."));
    const columns = ["experience.xp", "combat.kills", "combat.damage", "combat.deaths"];
    for (const key of ["objective.captures", "objective.hill_time", "scoreboard.score"])
      if (players.some(p => p.metrics?.[key] != null)) columns.push(key);
    const table = el("table", undefined, "scoreboard-table");
    table.append(el("caption", `${match.modeLabel || modeLabel(match.mode)} · ${mapLabel(match.map)}`, "sr-only"));
    const head = el("thead"), header = el("tr");
    for (const label of ["Player", ...columns.map(metricLabel), "Medals"]) { const cell = el("th", label); cell.scope = "col"; header.append(cell); }
    head.append(header); table.append(head);
    const tbody = el("tbody");
    for (const player of players) {
      const tr = el("tr"), name = el("td");
      name.append(playerLink(player, match.seasonId));
      if (player.team != null) name.append(el("span", " · " + player.team, "subtle"));
      tr.append(name);
      for (const key of columns) tr.append(el("td", number(player.metrics?.[key])));
      const count = player.medalsKnown === false || !player.medals ? null : Object.values(player.medals).reduce((sum, n) => sum + n, 0);
      tr.append(el("td", number(count))); tbody.append(tr);
    }
    if (!players.length) { const row = el("tr"), cell = el("td", "No human player rows available.", "empty"); cell.colSpan = columns.length + 2; row.append(cell); tbody.append(row); }
    table.append(tbody);
    const wrap = el("div", undefined, "table-wrap"); wrap.append(table); body.append(wrap); details.append(body); target.append(details);
  });
}
export function renderMedals(target, rows) {
  target.replaceChildren();
  if (!rows.length) { target.append(el("p", "No recorded medals yet.", "empty")); return; }
  for (const medal of sortedMedals(rows)) {
    const details = el("details", undefined, "medal-item"), summary = el("summary", undefined, "medal-row");
    const leader = medal.leaders[0];
    summary.append(el("strong", medalLabel(medal.key)), el("span", (leader?.displayName || "—") + (leader?.identityStatus === "unlinked" ? " · Unlinked" : ""), "medal-leader"), el("span", number(medal.count), "medal-count"));
    details.append(summary);
    const body = el("div", undefined, "medal-detail");
    body.append(el("p", medal.playerCount > medal.leaders.length ? `Top ${medal.leaders.length} of ${number(medal.playerCount)} players · all-time totals` : "Player totals · all time", "subtle"));
    for (const leader of medal.leaders) {
      const row = el("div", undefined, "medal-player"); row.append(playerLink(leader), el("strong", number(leader.value))); body.append(row);
    }
    details.append(body); target.append(details);
  }
}
export function renderPersonalMedals(target, counts) {
  target.replaceChildren();
  const rows = sortedMedals(Object.entries(counts || {}).filter(([, count]) => count > 0).map(([key, count]) => ({ key, count })));
  if (!rows.length) target.append(el("p", "No recorded medals yet.", "empty"));
  for (const medal of rows) { const row = el("div", undefined, "personal-medal"); row.append(el("span", medalLabel(medal.key)), el("strong", number(medal.count))); target.append(row); }
}
