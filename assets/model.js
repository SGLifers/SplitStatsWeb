export const metricLabel = (key) =>
  ({
    matches: "Recorded matches",
    "medals.total": "Medals",
    "combat.kills": "Kills",
    "combat.deaths": "Deaths",
    "combat.damage": "Damage",
    "combat.assists": "Assists",
    "combat.shots_fired": "Shots fired",
    "combat.hits": "Hits",
    "combat.precision_hits": "Precision hits",
    "combat.reloads": "Reloads",
    "combat.quick_swap_kills": "Quick-swap kills",
    "combat.portal_kills": "Portal kills",
    "combat.headshot_kills": "Headshot kills",
    "performance.mvps": "MVPs",
    "performance.team_mvps": "Team MVPs",
    "performance.best_on_team": "Best on team",
    "social.teabags": "Teabags",
    "portals.fired": "Portals fired",
    "portals.placed": "Portals placed",
    "experience.xp": "XP",
    "objective.captures": "Captures",
    "objective.hill_time": "Hill time (seconds)",
    "scoreboard.score": "Score",
    "royale.wins": "Royale wins",
  })[key] || key;
export function number(value) {
  return typeof value === "number" && Number.isFinite(value)
    ? new Intl.NumberFormat("en-US", { maximumFractionDigits: 2 }).format(value)
    : "—";
}
export function gameLogName(value) { return Array.from(value).slice(0, 20).join(""); }
export const modeLabel = (value) => ({
  koth: "King of the Hill", domination: "Domination", takedown: "Takedown",
  arena_royale: "Arena Royale",
  multiteam_hotzone: "Multi-team Hotzone",
  multiteam_domination: "Multi-team Domination",
  firecracker: "Firecracker", gungame: "Gun Game", hotzone: "Hotzone",
  teabag_confirmed: "Teabag Confirmed", splitball: "Splitball",
  deathmatch: "Deathmatch", unknown: "Unknown mode",
  tdm: "Team Deathmatch", ffa: "FFA Deathmatch",
})[value] || value;
export function mapLabel(value) {
  if (!value?.startsWith("/")) return value || "Unknown map";
  return value.split("?")[0].replace(/\/+$/, "").split("/").pop()
    .replace(/^UEDPIE_\d+_/, "").split(".")[0].replace(/^(MAP_|Map_)/, "")
    .replace(/^MultiTeam_/, "")
    .replace(/_Main$/, "").replace(/([a-z0-9])([A-Z])/g, "$1 $2")
    .replace(/([A-Za-z])(?=\d)/g, "$1 ").replace(/\bV (\d)/g, "V$1")
    .replaceAll("_", " ").trim() || "Unknown map";
}
export function knownTotal(profile, key) {
  return profile?.totals?.coverage?.[key] > 0
    ? profile.totals.totals[key]
    : null;
}
export function ratioValue(summary, percentage = false) {
  if (!summary || !Number.isInteger(summary.coveredMatches) || summary.coveredMatches <= 0
      || !Number.isFinite(summary.numerator) || !Number.isFinite(summary.denominator)
      || summary.numerator < 0 || summary.denominator < 0) return "—";
  if (summary.denominator === 0) return !percentage && summary.numerator > 0 ? "∞" : "—";
  const value = summary.numerator / summary.denominator * (percentage ? 100 : 1);
  return new Intl.NumberFormat('en-US', { minimumFractionDigits: percentage ? 1 : 2, maximumFractionDigits: percentage ? 1 : 2 }).format(value) + (percentage ? '%' : '');
}
export function recentMatches(values) {
  return [...values]
    .sort(
      (a, b) =>
        (b.sortTime || b.receivedAt || "").localeCompare(
          a.sortTime || a.receivedAt || "",
        ) || b.id.localeCompare(a.id),
    )
    .slice(0, 10);
}
export function serviceRoot(value) {
  if (!value) return null;
  const url = new URL(value);
  if (
    (url.protocol !== "https:" &&
      !(
        url.protocol === "http:" &&
        ["127.0.0.1", "localhost"].includes(url.hostname)
      )) ||
    url.username ||
    url.password ||
    url.search ||
    url.hash ||
    url.pathname !== "/"
  )
    throw new Error("Invalid statistics service configuration.");
  return url.href;
}

const medalNames = {
  MD_Hangman_Top5: "Top 5 (Arena Royale)", MD_Hangman_Top3: "Top 3 (Arena Royale)", MD_Hangman_HazardKill: "Hazard Kill",
  MD_FirstBlood: "First Blood", MD_Multikill_5: "5x Multikill", MD_Multikill_4: "4x Multikill",
  MD_Multikill_3: "3x Multikill", MD_Multikill_2: "2x Multikill", MD_Killstreak_15: "15 Killstreak",
  MD_Killstreak_10: "10 Killstreak", MD_Killstreak_5: "5 Killstreak", MD_KillStreak_EndStreak: "Ended Killstreak",
  MD_AvengerKill: "Avenger", MD_RevengeKill: "Revenge", MD_ComebackKill: "Comeback Kill",
  MD_LowHealthKill: "Low Health Kill", MD_LongDistanceKill: "Long Distance Kill", MD_PortalFlankKill: "Portal Flank Kill",
  MD_ThroughPortalKill: "Through Portal Kill", MD_SavedAlly: "Saved Ally", MD_GraveKill: "Grave Kill",
  MD_SuicideKill: "Suicide Kill", MD_CapturePoints_Capture: "Point Capture", MD_Defender: "Defender",
};
export function medalLabel(key) {
  return medalNames[key] || key.replace(/^MD_/, "").replaceAll("_", " ").replace(/([a-z])([A-Z])/g, "$1 $2");
}
export function sortedMedals(rows) {
  const order = Object.keys(medalNames);
  return [...rows].sort((a, b) => {
    const ai = order.indexOf(a.key), bi = order.indexOf(b.key);
    return (ai < 0 ? 999 : ai) - (bi < 0 ? 999 : bi) || medalLabel(a.key).localeCompare(medalLabel(b.key));
  });
}

export function steamDisplayName(value) {
  const name=String(value || '').trim();
  return name.replace(/(?:\s*[-|–—]\s*|\s+)(?:https?:\/\/)?(?:www\.)?(?:discord\.gg\/|discord(?:app)?\.com\/invite\/)\S+\s*$/i,'').trim() || name;
}
export function matchOnlyName(value) {
  return /^(?:(?:ace|anonymous|player)\s+[0-9]+|unknown\s+player)$/i.test(steamDisplayName(value).normalize('NFKC'));
}
