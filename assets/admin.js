import { serviceRoot, gameLogName } from "./model.js";

const $ = (id) => document.getElementById(id);
let root,
  token = null,
  generation = 0,
  requests = new AbortController(),
  popup;
let rows = [],
  members = new Map(),
  namesCursor = null,
  membersCursor = null,
  activeRow = null;
let previewLinks = null,
  batch = null,
  submitting = false;
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const node = (tag, text) => {
  const n = document.createElement(tag);
  if (text !== undefined) n.textContent = text;
  return n;
};
function status(text, error = false) {
  $("admin-status").textContent = text;
  $("admin-status").classList.toggle("error", error);
}
async function api(path, body, key) {
  const current = generation;
  const response = await fetch(new URL("v1/stats/admin/" + path, root), {
    method: body === undefined ? "GET" : "POST",
    credentials: "omit",
    redirect: "error",
    cache: "no-store",
    signal: AbortSignal.any([requests.signal, AbortSignal.timeout(25000)]),
    headers: {
      ...(body === undefined ? {} : { "Content-Type": "application/json" }),
      ...(token ? { Authorization: "Bearer " + token } : {}),
      ...(key ? { "Idempotency-Key": key } : {}),
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  const value = await response.json();
  if (current !== generation)
    throw new DOMException("Sign-in changed", "AbortError");
  if (!response.ok)
    throw new Error(value.error || "Administrator request failed.");
  return value;
}
function report(error) {
  if (error.name !== "AbortError") status(error.message, true);
}
function clearSession() {
  generation++;
  requests.abort();
  requests = new AbortController();
  token = null;
  try {
    popup?.close();
  } catch {}
  popup = null;
  rows = [];
  members.clear();
  activeRow = null;
  previewLinks = null;
  batch = null;
  $("admin-panel").hidden = true;
  $("review").hidden = true;
  $("sign-out").hidden = true;
  $("cancel-login").hidden = true;
  $("sign-in").disabled = false;
  $("account").textContent = "";
  for (const id of ["names", "members", "member-options", "preview-rows"])
    $(id).replaceChildren();
}
function base64url(bytes) {
  return btoa(String.fromCharCode(...bytes))
    .replaceAll("+", "-")
    .replaceAll("/", "_")
    .replaceAll("=", "");
}
async function login() {
  clearSession();
  const current = generation;
  popup = window.open(
    "about:blank",
    "sgl-admin-login",
    "popup,width=650,height=760",
  );
  if (!popup) {
    status("Allow the Discord sign-in popup, then try again.", true);
    return;
  }
  $("sign-in").disabled = true;
  $("cancel-login").hidden = false;
  try {
    const verifier = base64url(crypto.getRandomValues(new Uint8Array(48)));
    const challenge = base64url(
      new Uint8Array(
        await crypto.subtle.digest(
          "SHA-256",
          new TextEncoder().encode(verifier),
        ),
      ),
    );
    const start = await api("auth/start", { challenge });
    const auth = new URL(start.authorizationUrl);
    if (
      auth.origin !== "https://discord.com" ||
      auth.pathname !== "/oauth2/authorize" ||
      auth.searchParams.get("scope") !== "identify" ||
      auth.searchParams.get("response_type") !== "code"
    )
      throw new Error("Unexpected Discord sign-in URL.");
    popup.location.href = auth.href;
    status("Complete Discord sign-in in the popup. Waiting for confirmation…");
    for (let attempt = 0; attempt < 300 && current === generation; attempt++) {
      await sleep(2000);
      if (current !== generation) return;
      const result = await api("auth/poll", {
        requestId: start.requestId,
        verifier,
      });
      if (result.status !== "ready") continue;
      token = result.token;
      const user = await api("me");
      try {
        popup.close();
      } catch {}
      popup = null;
      $("account").textContent = "Signed in as " + user.displayName;
      $("sign-in").disabled = true;
      $("cancel-login").hidden = true;
      $("sign-out").hidden = false;
      $("admin-panel").hidden = false;
      status(
        "Choose links, preview the changes, then save. No names are assigned automatically.",
      );
      await Promise.all([loadNames(), loadMembers()]);
      return;
    }
    throw new Error("Sign-in expired. Start again.");
  } catch (error) {
    if (current === generation) {
      clearSession();
      report(error);
    }
  }
}
function memberLabel(m) {
  return `${m.displayName} (@${m.username}) · ${m.id}`;
}
function changed() {
  if (submitting) return;
  previewLinks = null;
  $("apply").disabled = true;
  $("review").hidden = true;
  const count = rows.filter((r) => r.discordId && r.input.value.trim()).length;
  $("selection-count").textContent = `${count} links selected`;
  $("preview").disabled = submitting || count < 1 || count > 25;
}
function activate(row) {
  activeRow?.tr.classList.remove("active");
  activeRow = row;
  row.tr.classList.add("active");
}
function showRows(values, append) {
  if (!append) {
    rows = [];
    activeRow = null;
    $("names").replaceChildren();
  }
  for (const value of values) {
    if (rows.some((r) => r.original === value.gameName)) continue;
    const tr = node("tr"),
      left = node("td"),
      right = node("td");
    const input = node("input");
    input.value = value.gameName;
    input.maxLength = 128;
    input.setAttribute(
      "aria-label",
      "Original Steam name for " + value.gameName,
    );
    const log = node("small", "Log name: " + gameLogName(input.value));
    const info = node(
      "small",
      value.linkedDiscordIds.length
        ? "Linked: " + value.linkedDiscordIds.join(", ")
        : "Unlinked",
    );
    if (value.ambiguous)
      info.append(
        node(
          "span",
          " · Duplicate in-game names may need per-match resolution.",
        ),
      );
    const memberInput = node("input");
    memberInput.setAttribute("list", "member-options");
    memberInput.autocomplete = "off";
    memberInput.placeholder = "Choose a member or paste their Discord ID";
    memberInput.setAttribute(
      "aria-label",
      "Discord member for " + value.gameName,
    );
    const row = {
      tr,
      input,
      memberInput,
      discordId: null,
      original: value.gameName,
    };
    input.addEventListener("input", () => {
      log.textContent = "Log name: " + gameLogName(input.value);
      changed();
    });
    memberInput.addEventListener("input", () => {
      const found = [...members.values()].find(
        (m) => memberLabel(m) === memberInput.value,
      );
      row.discordId =
        found?.id ||
        (/^\d{17,20}$/.test(memberInput.value) ? memberInput.value : null);
      changed();
    });
    for (const field of [input, memberInput])
      field.addEventListener("focus", () => activate(row));
    left.append(input, log);
    right.append(memberInput, info);
    tr.append(left, right);
    $("names").append(tr);
    rows.push(row);
  }
  if (!rows.length) {
    const tr = node("tr"),
      td = node(
        "td",
        "No unlinked names on this page. Load more if available, or show linked names.",
      );
    td.colSpan = 2;
    tr.append(td);
    $("names").replaceChildren(tr);
  }
  if (!activeRow && rows.length) activate(rows[0]);
  changed();
}
async function loadNames(append = false) {
  if (submitting)
    throw new Error("Wait for the current save before refreshing names.");
  const q = new URLSearchParams({
    includeLinked: $("include-linked").checked ? "1" : "0",
  });
  if (append && namesCursor) q.set("after", namesCursor);
  const result = await api("names?" + q);
  namesCursor = result.nextCursor;
  showRows(result.names, append);
  $("more-names").hidden = !namesCursor;
}
async function loadMembers(append = false, search = "") {
  const q = new URLSearchParams();
  if (search) q.set("search", search);
  else if (append && membersCursor) q.set("after", membersCursor);
  $("member-status").textContent = "Loading members…";
  const result = await api("members?" + q);
  membersCursor = result.nextCursor;
  for (const m of result.members) members.set(m.id, m);
  $("member-options").replaceChildren(
    ...[...members.values()].map((m) => {
      const option = node("option");
      option.value = memberLabel(m);
      return option;
    }),
  );
  if (!append) $("members").replaceChildren();
  for (const m of result.members) {
    const button = node("button", m.displayName);
    button.type = "button";
    button.append(node("small", `@${m.username} · ${m.id}`));
    button.addEventListener("click", () => {
      if (!activeRow || submitting) return;
      activeRow.discordId = m.id;
      activeRow.memberInput.value = memberLabel(m);
      changed();
      activeRow.memberInput.focus();
    });
    $("members").append(button);
  }
  $("member-status").textContent = result.members.length
    ? "Select a game-name row, then choose a member here or type in its member field."
    : "No matching members.";
  $("more-members").hidden = !membersCursor;
}
function selectedLinks() {
  return rows
    .filter((r) => r.discordId && r.input.value.trim())
    .map((r) => ({ gameName: r.input.value, discordId: r.discordId }));
}
function renderReview(values, jobs = false) {
  $("preview-rows").replaceChildren();
  for (const row of values) {
    const div = node(
      "div",
      `${row.gameName} → ${row.displayName || members.get(row.discordId)?.displayName || row.discordId}`,
    );
    div.className = "review-row";
    div.append(
      node(
        "small",
        jobs
          ? `${row.status}${row.reason ? ": " + row.reason : ""}`
          : `Log name: ${row.logName}${row.valid ? " · Ready" : " · " + row.error}`,
      ),
    );
    div.classList.toggle(
      "error",
      row.valid === false || row.status === "rejected",
    );
    div.classList.toggle("success", row.status === "published");
    $("preview-rows").append(div);
  }
  $("review").hidden = false;
}
async function preview() {
  const links = selectedLinks();
  $("preview").disabled = true;
  try {
    const result = await api("aliases/bulk", { links, dryRun: true });
    renderReview(result.rows);
    if (JSON.stringify(links) !== JSON.stringify(selectedLinks())) {
      changed();
      return;
    }
    previewLinks = result.valid ? links : null;
    batch = result.valid ? { id: crypto.randomUUID(), links } : null;
    $("apply").disabled = !result.valid;
    $("batch-status").hidden = true;
    status(
      result.valid
        ? `Review ${links.length} links below before saving.`
        : "Resolve the highlighted conflicts before saving.",
      !result.valid,
    );
    $("review").scrollIntoView({ block: "nearest", behavior: "smooth" });
  } finally {
    $("preview").disabled =
      selectedLinks().length < 1 || selectedLinks().length > 25;
  }
}
async function pollBatch() {
  if (!batch) return;
  const result = await api("batches/" + encodeURIComponent(batch.id));
  renderReview(result.jobs, true);
  const done = result.jobs.every((j) =>
    ["published", "rejected"].includes(j.status),
  );
  status(
    done
      ? "Link jobs finished. Refresh names to see remaining unlinked players."
      : "Link jobs are queued or processing. You can refresh their status.",
    result.jobs.some((j) => j.status === "rejected"),
  );
  return done;
}
async function apply() {
  if (!previewLinks || !batch || submitting) return;
  submitting = true;
  $("apply").disabled = true;
  $("preview").disabled = true;
  for (const row of rows) {
    row.input.disabled = true;
    row.memberInput.disabled = true;
  }
  try {
    await api("aliases/bulk", { links: batch.links, dryRun: false }, batch.id);
    $("batch-status").hidden = false;
    for (let i = 0; i < 30; i++) {
      if (await pollBatch()) {
        previewLinks = null;
        return;
      }
      await sleep(2000);
    }
  } catch (error) {
    $("apply").disabled = false;
    $("batch-status").hidden = false;
    throw new Error(
      "Save could not be confirmed. Retry this save or refresh its job status. " +
        error.message,
    );
  } finally {
    submitting = false;
    for (const row of rows) {
      row.input.disabled = false;
      row.memberInput.disabled = false;
    }
  }
}
$("sign-in").addEventListener("click", () => login().catch(report));
$("cancel-login").addEventListener("click", () => {
  clearSession();
  status("Sign-in cancelled.");
});
$("sign-out").addEventListener("click", async () => {
  try {
    if (token) await api("auth/logout", {});
  } catch {
  } finally {
    clearSession();
    status("Signed out.");
  }
});
$("refresh-names").addEventListener("click", () => loadNames().catch(report));
$("include-linked").addEventListener("change", () => loadNames().catch(report));
$("more-names").addEventListener("click", () => loadNames(true).catch(report));
$("more-members").addEventListener("click", () =>
  loadMembers(true).catch(report),
);
$("search-members").addEventListener("click", () =>
  loadMembers(false, $("member-search").value.trim()).catch(report),
);
$("member-search").addEventListener("keydown", (e) => {
  if (e.key === "Enter") $("search-members").click();
});
$("preview").addEventListener("click", () => preview().catch(report));
$("apply").addEventListener("click", () => apply().catch(report));
$("batch-status").addEventListener("click", () => pollBatch().catch(report));
try {
  const config = await (
    await fetch("site-config.json", { cache: "no-store", credentials: "omit" })
  ).json();
  root = serviceRoot(config.apiUrl);
  if (!root) throw new Error("The statistics service is not configured.");
} catch (error) {
  $("sign-in").disabled = true;
  report(error);
}
