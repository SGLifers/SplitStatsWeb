import {
  metricLabel,
  number,
  knownTotal,
  recentMatches,
  serviceRoot,
  modeLabel,
  mapLabel,
} from "./model.js";
const $ = (id) => document.getElementById(id);
const state = { root: null, metrics: [], cursor: null, rows: [], request: 0, season: null, seasonRequest: 0, playerRequest: 0 };
function el(tag, text, cls) {
  const node = document.createElement(tag);
  if (text !== undefined) node.textContent = text;
  if (cls) node.className = cls;
  return node;
}
function status(text, error = false) {
  $("status").textContent = text;
  $("status").classList.toggle("error", error);
}
async function api(path) {
  const url = new URL("v1/stats/" + path, state.root);
  if (state.season && path !== "seasons") url.searchParams.set("season", state.season);
  const response = await fetch(url, {
    credentials: "omit",
    redirect: "error",
    signal: AbortSignal.timeout(15000),
  });
  if (!response.ok)
    throw new Error(
      response.status === 404
        ? "No published stats for this selection yet."
        : response.status === 503
          ? "Community stats are temporarily paused."
          : "Stats could not be loaded. Please try again.",
    );
  return response.json();
}
function playerButton(row) {
  const button = el("button", row.displayName);
  button.type = "button";
  button.addEventListener("click", () => openPlayer(row.playerId));
  return button;
}
function renderRankings() {
  $("rankings").replaceChildren();
  $("chart").replaceChildren();
  if (!state.rows.length) {
    const tr = el("tr"),
      td = el("td", "No published stats for this selection yet.", "empty");
    td.colSpan = 4;
    tr.append(td);
    $("rankings").append(tr);
    $("chart").append(el("p", "No ranking data yet.", "empty"));
    return;
  }
  for (const row of state.rows) {
    const tr = el("tr");
    tr.append(el("td", String(row.rank)));
    const td = el("td");
    td.append(playerButton(row));
    tr.append(
      td,
      el("td", number(row.value)),
      el("td", `${row.coveredMatches}/${row.eligibleMatches} matches`),
    );
    $("rankings").append(tr);
  }
  const maximum = Math.max(...state.rows.map((r) => r.value), 1);
  for (const row of state.rows.slice(0, 5)) {
    const wrap = el("div"),
      name = el("div", undefined, "bar-name");
    name.append(playerButton(row), el("span", number(row.value)));
    const track = el("div", undefined, "track");
    track.setAttribute("role", "img");
    track.setAttribute(
      "aria-label",
      `${row.displayName}: ${number(row.value)} ${metricLabel($("metric").value)}`,
    );
    const mark = el("div", undefined, "mark");
    mark.style.width = `${Math.max(0, Math.min(100, (100 * row.value) / maximum))}%`;
    track.append(mark);
    wrap.append(name, track);
    $("chart").append(wrap);
  }
}
function renderMatches(target, values) {
  target.replaceChildren();
  if (!values.length) {
    target.append(el("p", "No recent matches.", "empty"));
    return;
  }
  for (const match of recentMatches(values)) {
    const details = el("details"),
      summary = el(
        "summary",
        `${match.modeLabel || modeLabel(match.mode)} · ${mapLabel(match.map)} · ${match.clockStatus === "verified" && match.endedAt ? new Date(match.endedAt).toLocaleString() : "Game timestamp unverified"}`,
      );
    details.append(
      summary,
      el(
        "p",
        `${match.completion} · Sources: ${(match.sources || []).join(", ")} · ${!match.rulesScope || match.rulesScope === "unknown" ? "Rules variant not recorded" : match.rulesScope}`,
      ),
    );
    if (match.scoreboard) {
      details.append(el("p", `Scoreboard: ${match.scoreboard.coveredPlayers} human rows matched to game-log participants${match.scoreboard.unlinkedRows ? ` · ${match.scoreboard.unlinkedRows} unmatched rows` : ""}.`));
      if (match.scoreboard.unmappedColumns?.length)
        details.append(el("p", `Unmapped columns: ${match.scoreboard.unmappedColumns.join(", ")}. Their values are excluded from totals.`));
    }
    if (match.metrics) {
      const list = el("ul");
      for (const [key, value] of Object.entries(match.metrics))
        list.append(el("li", `${metricLabel(key)}: ${number(value)}`));
      details.append(list);
    }
    for (const player of match.players || []) {
      const p = el("p", player.displayName);
      const list = el("ul");
      for (const [key, value] of Object.entries(player.metrics || {}))
        list.append(el("li", `${metricLabel(key)}: ${number(value)}`));
      details.append(p, list);
    }
    target.append(details);
  }
}
async function refresh(append = false) {
  if (!state.root) return;
  const request = ++state.request;
  const mode = $("mode").value,
    metric = $("metric").value;
  $("refresh").disabled = true;
  status("Loading stats…");
  try {
    const params = new URLSearchParams({ mode, metric });
    if (append && state.cursor) params.set("cursor", state.cursor);
    const result = await api("leaderboards?" + params);
    if (request !== state.request) return;
    state.rows = append ? state.rows.concat(result.rows) : result.rows;
    state.cursor = result.nextCursor;
    renderRankings();
    $("more").hidden = !state.cursor;
    $("value-heading").textContent = metricLabel(metric);
    $("ranking-title").textContent =
      metricLabel(metric) + " · " + $("season").selectedOptions[0].textContent;
    $("updated").textContent =
      "Updated " + new Date(result.computedAt).toLocaleString();
    status("Coverage shows how many recorded matches supplied each statistic.");
    if (mode !== "all") {
      const recent = await api(
        "modes/" + encodeURIComponent(mode) + "/matches",
      );
      if (request !== state.request) return;
      renderMatches($("mode-matches"), recent.matches);
      $("mode-panel").hidden = false;
    } else $("mode-panel").hidden = true;
  } catch (error) {
    if (request === state.request) {
      status(error.message, true);
      if (!append) {
        state.rows = [];
        renderRankings();
        $("mode-panel").hidden = true;
      }
    }
  } finally {
    if (request === state.request) $("refresh").disabled = false;
  }
}
async function openPlayer(id) {
  if (!state.root) return;
  const request = ++state.playerRequest, season = state.season;
  try {
    const [profile, recent] = await Promise.all([
      api("players/" + encodeURIComponent(id)),
      api("players/" + encodeURIComponent(id) + "/matches"),
    ]);
    if (request !== state.playerRequest || season !== state.season) return;
    $("player-name").textContent = profile.displayName;
    $("player-totals").replaceChildren();
    for (const key of [
      "matches",
      "medals.total",
      "combat.kills",
      "combat.deaths",
      "combat.damage",
      "experience.xp",
    ]) {
      const item = el("div");
      item.append(
        el("div", metricLabel(key), "total-label"),
        el("div", number(knownTotal(profile, key)), "total-value"),
        el(
          "div",
          profile.totals.coverage?.[key] > 0
            ? `${profile.totals.coverage[key]} covered matches`
            : "Not collected yet",
          "total-coverage",
        ),
      );
      $("player-totals").append(item);
    }
    renderMatches($("player-matches"), recent.matches);
    $("player-coverage").textContent =
      "Totals cover the selected season. Only the latest ten matches are shown. Objective statistics appear in each gamemode’s rankings and match details.";
    $("player-panel").hidden = false;
    $("player-panel").scrollIntoView({
      behavior: matchMedia("(prefers-reduced-motion: reduce)").matches
        ? "instant"
        : "smooth",
      block: "start",
    });
  } catch (error) {
    status(error.message, true);
  }
}
let searchTimer;
$("search").addEventListener("input", () => {
  clearTimeout(searchTimer);
  searchTimer = setTimeout(async () => {
    document.querySelector(".search-results")?.remove();
    if (!state.root || !$("search").value.trim()) return;
    try {
      const season = state.season;
      const result = await api(
        "players?" + new URLSearchParams({ prefix: $("search").value.trim() }),
      );
      if (season !== state.season) return;
      const list = el("div", undefined, "search-results");
      list.setAttribute("aria-live", "polite");
      for (const player of result.players) list.append(playerButton(player));
      if (!result.players.length)
        list.append(el("span", "No matching linked players."));
      document.querySelector(".filters").after(list);
    } catch (error) {
      status(error.message, true);
    }
  }, 300);
});
$("refresh").addEventListener("click", () => loadSeason(true));
$("mode").addEventListener("change", () => refresh());
$("season").addEventListener("change", () => loadSeason());
$("metric").addEventListener("change", () => refresh());
$("more").addEventListener("click", () => refresh(true));
$("close-player").addEventListener("click", () => {
  state.playerRequest++;
  $("player-panel").hidden = true;
});
async function initialize() {
  try {
    const response = await fetch("site-config.json", {
      cache: "no-store",
      credentials: "omit",
    });
    if (!response.ok)
      throw new Error("Dashboard configuration could not be loaded.");
    state.root = serviceRoot((await response.json()).apiUrl);
    if (!state.root) {
      status(
        "Community stats are not connected yet. Explore the tournament archive below.",
      );
      $("refresh").disabled = true;
      return;
    }
    const seasons = await api("seasons");
    $("season").replaceChildren();
    for (const season of seasons.seasons) {
      const option = el("option", season.label);
      option.value = season.id;
      $("season").append(option);
    }
    $("season").value = seasons.active;
    await loadSeason();
  } catch (error) {
    status(error.message, true);
  }
}
async function loadSeason(preserveFilters = false) {
  const request = ++state.seasonRequest;
  const previousMetric = preserveFilters ? $("metric").value : null;
  const previousMode = preserveFilters ? $("mode").value : null;
  state.season = $("season").value;
  state.request++; state.playerRequest++;
  state.cursor = null;
  document.querySelector(".search-results")?.remove();
  $("player-panel").hidden = true;
  $("mode-panel").hidden = true;
  $("refresh").disabled = true;
  try {
    const [metrics, modes] = await Promise.all([api("metrics"), api("modes")]);
    if (request !== state.seasonRequest) return;
    state.metrics = metrics.metrics;
    $("metric").replaceChildren();
    for (const metric of metrics.metrics) {
      const option = el(
        "option",
        metric.label + (metric.available ? "" : " · not collected"),
      );
      option.value = metric.key;
      option.disabled = !metric.available;
      $("metric").append(option);
    }
    $("metric").value = metrics.metrics.some(x => x.key === previousMetric && x.available)
      ? previousMetric : metrics.metrics.some(
      (x) => x.key === "medals.total" && x.available,
    )
      ? "medals.total"
      : metrics.metrics.find((x) => x.available)?.key || "medals.total";
    $("mode").replaceChildren();
    const all = el("option", "All modes"); all.value = "all"; $("mode").append(all);
    for (const mode of modes.modes) {
      const option = el("option", (mode.modeLabel || modeLabel(mode.mode)) + (mode.rulesScope && mode.rulesScope !== "unknown" ? " · " + mode.rulesScope : ""));
      option.value = mode.id;
      $("mode").append(option);
    }
    if (previousMode === "all" || modes.modes.some(x => x.id === previousMode))
      $("mode").value = previousMode;
    await refresh();
  } catch (error) {
    if (request === state.seasonRequest) status(error.message, true);
  } finally {
    if (request === state.seasonRequest) $("refresh").disabled = false;
  }
}
initialize();
