import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { webcrypto } from "node:crypto";
import { JSDOM } from "jsdom";
import { serviceRoot, gameLogName, steamDisplayName, matchOnlyName } from "../assets/model.js";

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
    steamDisplayName,
    matchOnlyName,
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
    const params=raw==='site-config.json'?new URLSearchParams():new URL(raw).searchParams;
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
          { gameName: "<img src=x onerror=x>", linkedDiscordIds: [], linked:false },
          { gameName: 'Known Steam', linkedDiscordIds:['111111111111111111'],linked:true },
          { gameName: 'Ace 0', linkedDiscordIds:[],linked:false,profileEligible:false },
        ],
        nextCursor: null,
      };
    else if (key === "members")
      value = {
        members: [
          {
            id: "111111111111111111",
            username: "cowchaser",
            displayName: "cowchaser",linked:true,profileId:'a'.repeat(32),profileDisplayName:'cowchaser',registeredNames:['cowchaser | discord.gg/sglifers'],
          },
          {id:'222222222222222222',username:'another',displayName:'Another user',linked:false,registeredNames:[]},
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
          profileDisplayName:steamDisplayName(v.gameName),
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
    if(value?.members && params.get('status') && params.get('status')!=='all')value.members=value.members.filter(m=>m.linked===(params.get('status')==='linked'));
    if(value?.names && params.get('status') && params.get('status')!=='all')value.names=value.names.filter(m=>m.profileEligible!==false && !!m.linked===(params.get('status')==='linked'));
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
  async function login({view='game'}={}) {
    w.document.getElementById("sign-in").click();
    await until(() => w.document.querySelectorAll("#names input").length>=1);
    if(view==='game') {
      const select=w.document.getElementById('admin-view');select.value='game';select.dispatchEvent(new w.Event('change'));
      await until(()=>w.document.querySelector('#names input')?.value==='cowchaser | discord.');
    }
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


test('Discord users is the default admin view with All, Linked and Unlinked filters',async()=>{
 const {w,dom,calls,login}=await mount();await login({view:'discord'});const d=w.document;
 assert.equal(d.getElementById('admin-view').value,'discord');assert.equal(d.getElementById('link-filter').value,'all');
 assert.equal(d.getElementById('member-directory').hidden,true);assert.equal(d.querySelectorAll('#names tr').length,2);
 assert.equal(calls.some(c=>c.key==='names'),false);assert.equal(d.getElementById('preview').disabled,true);
 d.getElementById('link-filter').value='linked';d.getElementById('link-filter').dispatchEvent(new w.Event('change'));
 await until(()=>d.querySelectorAll('#names tr').length===1);assert.match(d.getElementById('names').textContent,/Linked profile/);
 d.getElementById('link-filter').value='unlinked';d.getElementById('link-filter').dispatchEvent(new w.Event('change'));
 await until(()=>d.getElementById('names').textContent.includes('Another user'));assert.doesNotMatch(d.getElementById('names').textContent,/cowchaser/);
 dom.window.close();
});

test('in-game view filters names and makes placeholders read-only',async()=>{
 const {w,dom,login}=await mount();await login();const d=w.document;
 assert.equal(d.getElementById('member-directory').hidden,false);
 assert.equal(d.querySelector('input[aria-label="Original Steam name for Ace 0"]').disabled,true);
 d.getElementById('link-filter').value='linked';d.getElementById('link-filter').dispatchEvent(new w.Event('change'));
 await until(()=>d.querySelector('#names input')?.value==='Known Steam');assert.equal(d.querySelectorAll('#names tr').length,1);
 d.getElementById('link-filter').value='unlinked';d.getElementById('link-filter').dispatchEvent(new w.Event('change'));
 await until(()=>d.querySelector('#names input')?.value==='cowchaser | discord.');assert.equal(d.querySelectorAll('#names tr').length,2);
 assert.doesNotMatch(d.getElementById('names').textContent,/Ace 0/);dom.window.close();
});

test('Discord view links only explicitly entered Steam names and previews their cleaned display name',async()=>{
 const {w,dom,calls,login}=await mount();await login({view:'discord'});const d=w.document;
 const input=d.querySelector('#names input');input.value='cowchaser | DISCORD.GG/SGLifers';input.dispatchEvent(new w.Event('input'));
 d.getElementById('preview').click();await until(()=>!d.getElementById('apply').disabled);
 assert.match(d.getElementById('preview-rows').textContent,/Profile name: cowchaser · Log name/);
 assert.equal(calls.find(c=>c.key==='aliases/bulk').body.links.length,1);dom.window.close();
});


test('filtered empty member pages retain pagination and clear the empty message when rows arrive',async()=>{
 const {w,dom,login}=await mount();await login({view:'discord'});const d=w.document,original=w.fetch;
 w.fetch=async(input,options)=>{
   const url=new URL(input);
   if(url.pathname.endsWith('/members') && url.searchParams.get('status')==='linked') {
     const next=url.searchParams.get('after');return {ok:true,json:async()=>({members:next?[{id:'333333333333333333',username:'next',displayName:'Next member',linked:true,registeredNames:[]}]:[],nextCursor:next?null:'page2'})};
   }
   return original(input,options);
 };
 d.getElementById('link-filter').value='linked';d.getElementById('link-filter').dispatchEvent(new w.Event('change'));
 await until(()=>!d.getElementById('more-names').hidden);assert.match(d.getElementById('names').textContent,/No users match/);
 d.getElementById('more-names').click();await until(()=>d.getElementById('names').textContent.includes('Next member'));
 assert.doesNotMatch(d.getElementById('names').textContent,/No users match/);assert.equal(d.querySelectorAll('#names tr').length,1);dom.window.close();
});
