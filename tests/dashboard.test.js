import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { JSDOM } from "jsdom";
import * as model from "../assets/model.js";
const pause = () => new Promise((resolve) => setTimeout(resolve, 30));
async function mount({ configured = true, xss = false, native = false } = {}) {
  const fixtures = JSON.parse(
    await readFile(native ? "tests/fixtures/native-api.json" : "tests/fixtures/public-api.json", "utf8"),
  );
  const dom = new JSDOM(await readFile("index.html", "utf8"), {
    url: "https://example.test/SplitStatsWeb/",
    runScripts: "outside-only",
  });
  const w = dom.window;
  Object.assign(w, model);
  w.AbortSignal = globalThis.AbortSignal;
  w.matchMedia = () => ({ matches: true });
  w.HTMLElement.prototype.scrollIntoView = function () {};
  const calls = [];
  w.fetch = async (input) => {
    const raw = String(input);
    calls.push(raw);
    let key =
      raw === "site-config.json"
        ? raw
        : new URL(raw).pathname.replace("/v1/stats/", "");
    let value = fixtures[key];
    if (key === "site-config.json" && !configured) value = { apiUrl: "" };
    if (xss && key === "leaderboards") {
      value = structuredClone(value);
      value.rows[0].displayName = "<img src=x onerror=alert(1)>";
    }
    return {
      ok: !!value,
      status: value ? 200 : 404,
      json: async () => structuredClone(value),
    };
  };
  const code = (await readFile("assets/stats.js", "utf8")).replace(
    /^import[\s\S]*?;\r?\n/,
    "",
  );
  w.eval(code);
  await pause();
  return { w, dom, calls, fixtures };
}
test("dashboard renders real producer/backend fixture and opens a player", async () => {
  const { w, dom } = await mount();
  const d = w.document;
  assert.match(d.getElementById("rankings").textContent, /Rénée/);
  assert.match(d.getElementById("rankings").textContent, /1\/1 matches/);
  assert.ok(
    [...d.getElementById("metric").options].find(
      (o) => o.value === "combat.kills",
    ).disabled,
  );
  d.querySelector("#rankings button").click();
  await pause();
  assert.equal(d.getElementById("player-panel").hidden, false);
  assert.equal(d.getElementById("player-name").textContent, "Rénée");
  assert.match(
    d.getElementById("player-totals").textContent,
    /Not collected yet/,
  );
  assert.equal(d.querySelectorAll("#player-matches details").length, 1);
  const mode = d.getElementById("mode");
  mode.value = "community~domination~unknown";
  mode.dispatchEvent(new w.Event("change"));
  await pause();
  assert.equal(d.getElementById("mode-panel").hidden, false);
  d.getElementById("close-player").click();
  assert.equal(d.getElementById("player-panel").hidden, true);
  dom.window.close();
});
test("display names are text, never executable markup", async () => {
  const { w, dom } = await mount({ xss: true });
  assert.equal(
    w.document.querySelectorAll("#rankings img, #chart img").length,
    0,
  );
  assert.match(w.document.getElementById("rankings").textContent, /<img src=x/);
  dom.window.close();
});
test("unconfigured service still offers the tournament without making API calls", async () => {
  const { w, dom, calls } = await mount({ configured: false });
  assert.deepEqual(calls, ["site-config.json"]);
  assert.match(
    w.document.getElementById("status").textContent,
    /tournament archive/,
  );
  assert.equal(w.document.getElementById("refresh").disabled, true);
  dom.window.close();
});

test("native scoreboard stats render season requests, XP, real zero and recent match coverage", async () => {
  const { w, dom, calls } = await mount({ native: true });
  const d = w.document;
  assert.equal(d.getElementById("season").value, "initial");
  assert.match(d.getElementById("ranking-title").textContent, /Initial season/);
  assert.ok(![...d.getElementById("metric").options].find(o => o.value === "combat.kills").disabled);
  d.querySelector("#rankings button").click();
  await pause();
  assert.match(d.getElementById("player-totals").textContent, /XP1,200/);
  assert.match(d.getElementById("player-totals").textContent, /Deaths0/);
  assert.match(d.getElementById("player-matches").textContent, /Scoreboard: 2 human rows/);
  const requests = calls.filter(c => c.includes("/v1/stats/") && !c.endsWith("/seasons"));
  assert.ok(requests.length > 3 && requests.every(c => new URL(c).searchParams.get("season") === "initial"));
  dom.window.close();
});

test("refresh discovers new modes and metrics while preserving selected filters", async () => {
  const { w, dom, fixtures } = await mount();
  const d = w.document;
  d.getElementById("mode").value = "community~domination~unknown";
  d.getElementById("mode").dispatchEvent(new w.Event("change"));
  await pause();
  const selectedMetric = d.getElementById("metric").value;
  fixtures.metrics.metrics.find(m => m.key === "combat.kills").available = true;
  fixtures.modes.modes.push({id: "season#initial~tdm~unknown", mode: "tdm", rulesScope: "unknown"});
  d.getElementById("refresh").click();
  await pause();
  assert.equal(d.getElementById("mode").value, "community~domination~unknown");
  assert.equal(d.getElementById("metric").value, selectedMetric);
  assert.ok([...d.getElementById("mode").options].some(o => o.value === "season#initial~tdm~unknown"));
  assert.equal([...d.getElementById("metric").options].find(o => o.value === "combat.kills").disabled, false);
  dom.window.close();
});
