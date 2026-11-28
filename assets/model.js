export const metricLabel = (key) =>
  ({
    matches: "Recorded matches",
    "medals.total": "Medals",
    "combat.kills": "Kills",
    "combat.deaths": "Deaths",
    "combat.damage": "Damage",
    "experience.xp": "XP",
    "objective.captures": "Captures",
    "objective.hill_time": "Hill time",
    "scoreboard.score": "Score",
  })[key] || key;
export function number(value) {
  return typeof value === "number" && Number.isFinite(value)
    ? new Intl.NumberFormat("en-US", { maximumFractionDigits: 2 }).format(value)
    : "—";
}
export function gameLogName(value) { return Array.from(value).slice(0, 20).join(""); }
export function knownTotal(profile, key) {
  return profile?.totals?.coverage?.[key] > 0
    ? profile.totals.totals[key]
    : null;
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
