import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { webcrypto } from "node:crypto";
import { JSDOM } from "jsdom";
import { serviceRoot, gameLogName } from "../assets/model.js";

const pause = () => new Promise((resolve) => setTimeout(resolve, 10));
async function until(predicate) {
  for (let i = 0; i < 100; i++) {
    if (predicate()) return;
    await pause();
  }
  assert.fail("UI did not reach the expected state");
}
async function mount({ failSave = false } = {}) {
  const dom = new JSDOM(await readFile("admin.html", "utf8"), {
    url: "https://example.test/SplitStatsWeb/admin.html",
    runScripts: "outside-only",
  });
  const w = dom.window,
    calls = [];
  let saves = 0;
  Object.assign(w, {
    serviceRoot,
    gameLogName,
    TextEncoder,
    AbortController,
    AbortSignal,
  });
  Object.defineProperty(w, "crypto", { value: webcrypto });
  w.HTMLElement.prototype.scrollIntoView = function () {};
  w.open = () => ({ location: { href: "about:blank" }, close() {} });
  const timeout = w.setTimeout.bind(w);
  w.setTimeout = (fn, ms, ...args) =>
    timeout(fn, ms === 2000 ? 1 : ms, ...args);
  w.fetch = async (input, options = {}) => {
    const raw = String(input),
      key =
        raw === "site-config.json"
          ? raw
          : new URL(raw).pathname.split("/admin/")[1];
    const body = options.body ? JSON.parse(options.body) : null;
    calls.push({ key, options, body });
    let value,
      status = 200;
    if (key === "site-config.json")
      value = { apiUrl: "https://api.example.test" };
    else if (key === "auth/start")
      value = {
        authorizationUrl:
          "https://discord.com/oauth2/authorize?scope=identify&response_type=code",
        requestId: "r".repeat(43),
      };
    else if (key === "auth/poll")
      value = { status: "ready", token: "s".repeat(64) };
    else if (key === "auth/logout") value = { signedOut: true };
    else if (key === "me") value = { displayName: "Admin" };
    else if (key === "names")
      value = {
        names: [
          { gameName: "cowchaser | discord.", linkedDiscordIds: [] },
          { gameName: "<img src=x onerror=x>", linkedDiscordIds: [] },
        ],
        nextCursor: null,
      };
    else if (key === "members")
      value = {
        members: [
          {
            id: "111111111111111111",
            username: "cowchaser",
            displayName: "cowchaser",
          },
        ],
        nextCursor: null,
      };
    else if (key === "aliases/bulk" && body.dryRun)
      value = {
        valid: true,
        rows: body.links.map((v) => ({
          ...v,
          displayName: "cowchaser",
          logName: gameLogName(v.gameName),
          valid: true,
        })),
      };
    else if (key === "aliases/bulk") {
      saves++;
      if (failSave && saves === 1) {
        status = 503;
        value = { error: "Temporary transport failure" };
      } else value = { jobs: [{ jobId: "job", status: "received" }] };
    } else if (key?.startsWith("batches/"))
      value = {
        jobs: [
          {
            gameName: "cowchaser | discord.gg/sglifers",
            discordId: "111111111111111111",
            status: "published",
          },
        ],
      };
    else {
      status = 404;
      value = { error: "Unknown request" };
    }
    return {
      ok: status < 400,
      status,
      json: async () => structuredClone(value),
    };
  };
  const code = (await readFile("assets/admin.js", "utf8")).replace(
    /^import[\s\S]*?;\r?\n/,
    "",
  );
  await w.eval("(async () => {" + code + "})()");
  async function login() {
    w.document.getElementById("sign-in").click();
    await until(() => w.document.querySelectorAll("#names input").length === 4);
  }
  return { w, dom, calls, login };
}

test("admin page does not fetch private directories before sign-in", async () => {
  const { w, dom, calls } = await mount();
  assert.equal(w.document.getElementById("admin-panel").hidden, true);
  assert.deepEqual(
    calls.map((v) => v.key),
    ["site-config.json"],
  );
  dom.window.close();
});

test("admin signs in using PKCE and renders private names as text only", async () => {
  const { w, dom, calls, login } = await mount();
  await login();
  assert.equal(
    w.document.querySelectorAll("#names img, #names script").length,
    0,
  );
  assert.equal(
    w.document.querySelectorAll("#names input")[2].value,
    "<img src=x onerror=x>",
  );
  assert.match(
    calls.find((v) => v.key === "auth/start").body.challenge,
    /^[A-Za-z0-9_-]{43}$/,
  );
  assert.equal(
    calls.find((v) => v.key === "auth/poll").options.headers.Authorization,
    undefined,
  );
  assert.equal(w.localStorage.length, 0);
  assert.equal(w.sessionStorage.length, 0);
  assert.ok(!w.document.body.textContent.includes("s".repeat(64)));
  w.document.getElementById("sign-out").click();
  await until(() => w.document.getElementById("admin-panel").hidden);
  assert.equal(w.document.getElementById("names").children.length, 0);
  dom.window.close();
});

test("original name preview shows the log prefix and edits invalidate approval", async () => {
  const { w, dom, login } = await mount();
  await login();
  const d = w.document;
  const [game, member] = d.querySelectorAll("#names input");
  game.value = "cowchaser | discord.gg/sglifers";
  game.dispatchEvent(new w.Event("input"));
  member.value = "111111111111111111";
  member.dispatchEvent(new w.Event("input"));
  d.getElementById("preview").click();
  await until(() => !d.getElementById("apply").disabled);
  assert.match(
    d.getElementById("preview-rows").textContent,
    /Log name: cowchaser \| discord\./,
  );
  game.value = "Changed";
  game.dispatchEvent(new w.Event("input"));
  assert.equal(d.getElementById("apply").disabled, true);
  dom.window.close();
});

test("uncertain bulk save retries the same idempotency identity and shows job result", async () => {
  const { w, dom, calls, login } = await mount({ failSave: true });
  await login();
  const d = w.document;
  const member = d.querySelectorAll("#names input")[1];
  member.value = "111111111111111111";
  member.dispatchEvent(new w.Event("input"));
  d.getElementById("preview").click();
  await until(() => !d.getElementById("apply").disabled);
  d.getElementById("apply").click();
  await until(() =>
    d
      .getElementById("admin-status")
      .textContent.includes("Save could not be confirmed"),
  );
  d.getElementById("apply").click();
  await until(() =>
    d.getElementById("preview-rows").textContent.includes("published"),
  );
  const saves = calls.filter((v) => v.key === "aliases/bulk" && !v.body.dryRun);
  assert.equal(saves.length, 2);
  assert.equal(
    saves[0].options.headers["Idempotency-Key"],
    saves[1].options.headers["Idempotency-Key"],
  );
  dom.window.close();
});
