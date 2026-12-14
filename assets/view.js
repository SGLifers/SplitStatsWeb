import { metricLabel, number, recentMatches, mapLabel, modeLabel, medalLabel, sortedMedals, serviceRoot, matchOnlyName } from "./model.js?v=20261213-portal-weapons";
import { renderWeaponTable } from './weapons.js?v=20261213-portal-weapons';

export function el(tag, text, cls) {
  const node = document.createElement(tag);
  if (text !== undefined) node.textContent = text;
  if (cls) node.className = cls;
  return node;
}
export function playerLink(player, season = null) {
  let label = el("span", player.displayName);
  if (!matchOnlyName(player.displayName) && /^[a-zA-Z0-9_-]{1,96}$/.test(player.playerId || "")) {
    label = el("a", player.displayName, "player-link");
    const query = new URLSearchParams({ id: player.playerId });
    if (season) query.set("season", season);
    label.href = "player.html?" + query;
  }
  return label;
}
export function updatedAt(value) {
  return value && Number.isFinite(Date.parse(value)) ? "Updated " + new Date(value).toISOString().replace("T", " ").slice(0, 16) + " UTC" : "";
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
export function matchDate(match) {
  const verified = match.clockStatus === "verified" && match.endedAt;
  const date = verified ? match.endedAt : match.receivedAt;
  return date && Number.isFinite(Date.parse(date)) ? new Date(date).toISOString().replace("T", " ").slice(0, 16) : "—";
}
export function finishLabel(reason) {
  return ({ "Experience.OutcomeReason.ScoreLimitReached": "Score limit", "Experience.OutcomeReason.Timeout.Normal": "Timeout",
    "Experience.OutcomeReason.Timeout.SuddenDeath": "Sudden death timeout", "Experience.OutcomeReason.Takedown.TeamWipe": "Team wipe",
    "TimeLimit": "Timeout" })[reason] || "—";
}
export function renderMatches(target, values, personal = false) {
  target.replaceChildren();
  if (!values.length) { target.append(el("p", "No recent matches.", "empty")); return; }
  recentMatches(values).forEach(match => {
    const details = el("details", undefined, "match-item");
    details.dataset.matchId=match.id;
    const summary = el("summary", undefined, "match-row");
    summary.addEventListener("click", () => {
      for (const other of target.querySelectorAll("details[open]")) if (other !== details) other.open = false;
    });
    const players = match.players || (match.metrics ? [{ displayName: match.displayName, playerId: match.playerId, metrics: match.metrics, team: match.team, teamIndex: match.teamIndex, weaponStats:match.weaponStats }] : []);
    const result = match.result || {};
    const score = result.scores?.length ? result.scores.map(s => number(s.value)).join(" – ") : "—";
    const cells = [match.modeLabel || modeLabel(match.mode), mapLabel(match.map), score,
      result.draw ? "Draw" : result.winner || "—", finishLabel(result.endedReason), number(match.playerCount ?? (personal ? null : players.length)), matchDate(match)];
    const labels = ["Mode", "Map", "Score", "Winner", "Ended", "Players", "Date (UTC)"];
    cells.forEach((text, i) => { const cell = el("span", text); cell.dataset.label = labels[i]; summary.append(cell); });
    summary.children[6].title = match.clockStatus === "verified" && match.endedAt ? "Verified match end time (UTC)" : "Game timestamp is unverified; server receipt time (UTC) is shown.";
    summary.children[2].title = result.scoreKind === "round_wins" ? "Rounds won" : (result.scores || []).map(s => `${s.name || "Team"}: ${number(s.value)}`).join(" · ");
    details.append(summary);
    const body = el("div", undefined, "match-detail");
    const columns = ["experience.xp", "combat.kills", "combat.damage", "combat.deaths"];
    for (const key of ["combat.assists", "combat.shots_fired", "combat.hits", "combat.precision_hits", "combat.reloads",
      "combat.quick_swap_kills", "combat.portal_kills", "combat.headshot_kills", "performance.mvps", "performance.team_mvps", "performance.best_on_team", "social.teabags",
      "portals.fired", "portals.placed", "objective.captures", "objective.hill_time", "scoreboard.score", "royale.wins"])
      if (players.some(p => p.metrics?.[key] != null)) columns.push(key);
    const groups = new Map();
    for (const player of [...players].sort((a,b) => (a.teamIndex ?? 33) - (b.teamIndex ?? 33))) {
      const key = player.teamIndex ?? "players";
      if (!groups.has(key)) groups.set(key, { name: player.team || (key === "players" ? "Players" : `Team ${key}`), players: [] });
      groups.get(key).players.push(player);
    }
    if (!players.length) body.append(el("p", "No human player rows available.", "empty"));
    const boards = el("div", undefined, "match-scoreboards");
    for (const group of groups.values()) {
      const section = el("section", undefined, "match-team");
      section.append(el("h3", group.name));
      const table = el("table", undefined, "scoreboard-table");
      table.append(el("caption", `${match.modeLabel || modeLabel(match.mode)} · ${mapLabel(match.map)} · ${group.name}`, "sr-only"));
      const head = el("thead"), header = el("tr");
      for (const label of ["Player", ...columns.map(metricLabel)]) { const cell = el("th", label); cell.scope = "col"; header.append(cell); }
      head.append(header); table.append(head);
      const tbody = el("tbody");
      for (const player of group.players) {
        const tr = el("tr"), name = el("td"); name.append(playerLink(player, match.seasonId)); tr.append(name);
        for (const key of columns) tr.append(el("td", number(player.metrics?.[key])));
        tbody.append(tr);
      }
      table.append(tbody);
      const wrap = el("div", undefined, "table-wrap"); wrap.append(table); section.append(wrap); boards.append(section);
    }
    body.append(boards);
    if (result.rounds?.length > 1) {
      const section=el("section",undefined,"match-rounds");section.append(el("h3","Rounds"));
      const table=el("table",undefined,"scoreboard-table");table.append(el("caption","Individual round results","sr-only"));
      const head=el("thead"),header=el("tr");
      for(const label of ["Round","Winner","Round points","Ended"]) {const th=el("th",label);th.scope="col";header.append(th);}
      head.append(header);table.append(head);const tbody=el("tbody");
      for(const round of result.rounds) {
        const tr=el("tr"),score=el("td",round.scores?.length?round.scores.map(s=>number(s.value)).join(" – "):"—");
        score.title=(round.scores||[]).map(s=>`${s.name||"Team"}: ${number(s.value)}`).join(" · ");
        tr.append(el("td",String(round.ordinal)),el("td",round.draw?"Draw":round.winner||"—"),score,el("td",finishLabel(round.endedReason)));tbody.append(tr);
      }
      table.append(tbody);const wrap=el("div",undefined,"table-wrap");wrap.append(table);section.append(wrap);body.append(section);
    }
    const weaponPlayers=players.filter(p=>p.weaponStats?.rows?.length);
    if(weaponPlayers.length){const panel=el('details',undefined,'match-weapons'),heading=el('summary','Weapon breakdowns'),label=el('label','Player'),select=el('select'),table=el('div');select.setAttribute('aria-label','Player weapon breakdown');
      weaponPlayers.forEach((p,i)=>{const option=el('option',p.displayName);option.value=String(i);select.append(option);});label.append(select);panel.append(heading,label,table);
      const show=()=>renderWeaponTable(table,weaponPlayers[Number(select.value)||0].weaponStats);select.addEventListener('change',show);show();body.append(panel);}
    details.append(body); target.append(details);
  });
}
export function renderMedals(target, rows) {
  target.replaceChildren();
  if (!rows.length) { target.append(el("p", "No recorded medals yet.", "empty")); return; }
  for (const medal of sortedMedals(rows.map(medal=>({...medal,leaders:medal.leaders.filter(player=>!matchOnlyName(player.displayName))})))) {
    const details = el("details", undefined, "medal-item"), summary = el("summary", undefined, "medal-row");
    summary.append(el("strong", medalLabel(medal.key)), el("span", medal.leaders[0]?.displayName || "—", "medal-leader"), el("span", number(medal.count), "medal-count"));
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
  if (!rows.length) {target.append(el("p", "No recorded medals yet.", "empty"));return;}
  const tools=el('div',undefined,'medal-tools'),search=el('input'),found=el('span',undefined,'subtle');
  search.type='search';search.placeholder='Find a medal';search.setAttribute('aria-label','Find a medal');tools.append(search,found);
  const table=el('table',undefined,'profile-medals-table'),head=el('thead'),header=el('tr'),body=el('tbody');
  table.append(el('caption','All-time medals','sr-only'));
  let order='count',descending=true;
  const headings={};
  for(const [key,label] of [['name','Medal'],['count','Count']]) {
    const th=el('th'),button=el('button',label,'table-sort');th.scope='col';button.type='button';
    button.addEventListener('click',()=>{descending=order===key?!descending:key==='count';order=key;draw();});
    th.append(button);header.append(th);headings[key]=th;
  }
  head.append(header);table.append(head,body);
  const wrap=el('div',undefined,'table-wrap');wrap.append(table);
  const empty=el('p','No medals match your search.','empty');empty.hidden=true;target.append(tools,wrap,empty);
  function draw() {
    const query=search.value.trim().normalize('NFKC').toLocaleLowerCase();
    const visible=rows.filter(row=>medalLabel(row.key).normalize('NFKC').toLocaleLowerCase().includes(query));
    visible.sort((a,b)=>{
      const compare=order==='count'?a.count-b.count:medalLabel(a.key).localeCompare(medalLabel(b.key));
      return (descending?-compare:compare)||medalLabel(a.key).localeCompare(medalLabel(b.key));
    });
    for(const [key,th] of Object.entries(headings))th.setAttribute('aria-sort',key===order?(descending?'descending':'ascending'):'none');
    body.replaceChildren();
    for(const row of visible){const tr=el('tr');tr.append(el('td',medalLabel(row.key)),el('td',number(row.count)));body.append(tr);}
    found.textContent=`${number(visible.length)} ${visible.length===1?'medal':'medals'}`;empty.hidden=visible.length>0;wrap.hidden=!visible.length;
  }
  search.addEventListener('input',draw);draw();
}
