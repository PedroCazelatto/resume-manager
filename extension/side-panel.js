// The side panel (F45, F77): shows whether Resume Manager answers and which profile is selected in
// it, and "Use this page". Pressing it asks Chrome for the site once (Art. III.2), reads the page
// the user is on, and sends it to the app only. The app's model says what the page is: a posting
// without a form becomes a resume in the app's list; a form is answered from the profile, and its
// empty fields are filled here. Nothing is clicked or sent on the page.

import {
  answerMessage,
  combineFrames,
  DEFAULT_APP,
  EXTENSION_HEADERS,
  formatElapsed,
  formSummary,
  frameSites,
  isSecurityCheck,
  itemsByFrame,
  readablePage,
  readAppAddress,
  shownValue,
  siteName,
  sitePattern,
  sourceLine,
} from "./panel-logic.js";

const appStatus = document.getElementById("app-status");
const profileStatus = document.getElementById("profile-status");
const usePage = /** @type {HTMLButtonElement} */ (document.getElementById("use-page"));
const result = document.getElementById("result");
const resultText = document.getElementById("result-text");
const resultNote = document.getElementById("result-note");
const resultActions = document.getElementById("result-actions");
const details = document.getElementById("details");
const addressForm = document.getElementById("address-form");
const addressInput = /** @type {HTMLInputElement} */ (document.getElementById("address"));
const addressError = document.getElementById("address-error");

let app = DEFAULT_APP;
let busy = false;
/** The active tab of this window, kept up to date so a press can ask for its site at once. */
let tab = /** @type {chrome.tabs.Tab | null} */ (null);
let timer = /** @type {ReturnType<typeof setInterval> | null} */ (null);

/**
 * Shows what happened after a press, and clears the lists below it.
 * @param {string} text
 * @param {"done" | "problem" | "note" | "working"} tone
 * @param {string} [note]
 */
function show(text, tone, note) {
  result.hidden = false;
  resultText.textContent = text;
  resultText.className = tone === "working" ? "" : tone;
  resultNote.hidden = !note;
  resultNote.textContent = note ?? "";
  resultActions.replaceChildren();
  resultActions.hidden = true;
  details.replaceChildren();
}

function updateButton() {
  usePage.disabled = busy;
}

async function checkApp() {
  appStatus.className = "";
  try {
    const response = await fetch(`${app}/api/extension/status`, { headers: EXTENSION_HEADERS, credentials: "include", cache: "no-store" });
    if (!response.ok) throw new Error(String(response.status));
    const { profile } = await response.json();
    appStatus.textContent = `Connected to Resume Manager at ${app}.`;
    profileStatus.hidden = false;
    profileStatus.textContent = profile ? `Profile: ${profile}` : "No profile is selected in Resume Manager.";
    profileStatus.className = profile ? "" : "problem";
  } catch {
    appStatus.textContent = `Resume Manager isn't running at ${app}.`;
    appStatus.className = "problem";
    profileStatus.hidden = true;
  }
}

async function trackTab() {
  const [active] = await chrome.tabs.query({ active: true, currentWindow: true });
  tab = active ?? null;
}

/** Shows the time spent while the app works (Art. V.8). */
function startWorking(text) {
  stopWorking();
  const started = Date.now();
  const tick = () => show(`${text} ${formatElapsed(Date.now() - started)}`, "working");
  tick();
  timer = setInterval(tick, 1000);
}

function stopWorking() {
  if (timer) clearInterval(timer);
  timer = null;
}

/**
 * Reads the page in every frame the extension may read: the page's own, and those of the sites
 * the user allowed (F77).
 * @param {chrome.tabs.Tab} target
 */
async function readFrames(target) {
  await chrome.scripting.executeScript({ target: { tabId: target.id, allFrames: true }, files: ["page.js"] });
  return chrome.scripting.executeScript({
    target: { tabId: target.id, allFrames: true },
    func: () => /** @type {any} */ (globalThis).resumeManagerPage.read(),
  });
}

/**
 * Puts the answers into the frames they belong to, and answers what happened to each, by the
 * page-wide field number.
 * @param {chrome.tabs.Tab} target
 * @param {any[]} items
 * @param {Record<number, { frameId: number, field: number }>} frameOf
 */
async function fillFrames(target, items, frameOf) {
  /** @type {Record<number, string>} */
  const statuses = {};
  for (const [frameId, frameItems] of itemsByFrame(items, frameOf)) {
    try {
      const [injection] = await chrome.scripting.executeScript({
        target: { tabId: target.id, frameIds: [frameId] },
        func: (answers) => /** @type {any} */ (globalThis).resumeManagerPage.fill(answers),
        args: [frameItems],
      });
      for (const { field, status } of injection?.result ?? []) {
        const id = Object.keys(frameOf).find((key) => frameOf[key].frameId === frameId && frameOf[key].field === field);
        if (id !== undefined) statuses[Number(id)] = status;
      }
    } catch {
      // A frame that went away: its answers are listed as not filled.
    }
  }
  return statuses;
}

/**
 * Adds a list to the side panel, under a heading: one entry per item.
 * @param {string} heading
 * @param {any[]} items
 * @param {(item: any) => (string | { text: string, className?: string })[]} lines
 * @param {string} [note]
 */
function addList(heading, items, lines, note) {
  if (items.length === 0) return;
  const section = document.createElement("section");
  const title = document.createElement("h2");
  title.textContent = heading;
  section.append(title);
  if (note) {
    const text = document.createElement("p");
    text.className = "note";
    text.textContent = note;
    section.append(text);
  }
  const list = document.createElement("ul");
  for (const item of items) {
    const entry = document.createElement("li");
    for (const line of lines(item)) {
      const text = document.createElement("p");
      // Page labels and answers are shown as text, never as HTML (Art. II.7).
      if (typeof line === "string") text.textContent = line;
      else {
        text.textContent = line.text;
        if (line.className) text.className = line.className;
      }
      entry.append(text);
    }
    list.append(entry);
  }
  section.append(list);
  details.append(section);
}

const labelOf = (item) => ({ text: item.label || "(no label)", className: "label" });

/** Lists what was filled, and every field that wasn't, with why (F77). */
function showForm(plan, statuses, warning) {
  const summary = formSummary(plan, statuses);
  show(summary.headline.text, summary.headline.tone, warning);
  addList("Filled", summary.filled, (item) => [
    labelOf(item),
    shownValue(item.value),
    { text: sourceLine(item), className: "note" },
    ...item.problems.map((problem) => ({ text: problem, className: "problem" })),
  ]);
  addList("Not in your profile", summary.notInProfile, (item) => [labelOf(item)], "Left empty. If one of these is true, you can add it to your profile.");
  addList("Not answered", summary.notAnswered, (item) => [labelOf(item), { text: item.reason, className: "note" }]);
  addList("Pick these by hand", summary.byHand, (item) => [
    labelOf(item),
    item.value === null ? { text: "Not in your profile", className: "note" } : item.value,
    ...(item.value === null ? [] : [{ text: `From your profile: ${item.sources.join(", ")}`, className: "note" }]),
  ]);
  addList("Left alone", summary.leftAlone, (item) => [labelOf(item)], "They already had a value.");
  addList("Couldn't be filled", summary.missing, (item) => [labelOf(item)], "The field changed or left the page.");
}

/**
 * Reads the app's answer, one JSON message per line, as it comes.
 * @param {Response} response
 * @param {(message: any) => void} onMessage
 */
async function readMessages(response, onMessage) {
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split("\n");
    buffer = lines.pop() ?? "";
    for (const line of lines) if (line.trim()) onMessage(JSON.parse(line));
  }
  if (buffer.trim()) onMessage(JSON.parse(buffer));
}

/**
 * Offers to allow the other sites whose frames may hold the form (F77), or to go on without them.
 * @param {chrome.tabs.Tab} target
 * @param {string[]} sites
 */
function offerFrameSites(target, sites) {
  const names = sites.map(siteName).join(", ");
  show(`This page shows content from ${names}, which may hold the form. Allow it so the extension can read and fill it.`, "note");
  const allow = document.createElement("button");
  allow.type = "button";
  allow.textContent = sites.length === 1 ? `Allow ${names}` : "Allow these sites";
  allow.addEventListener("click", () => {
    // Asked in the click itself, which Chrome needs.
    chrome.permissions.request({ origins: sites }).then(
      (granted) => {
        if (granted) void usePageOf(target, { askFrames: false });
        else show("The extension can't read those sites until you allow them.", "problem");
      },
      () => show("This page can't be read.", "problem"),
    );
  });
  const without = document.createElement("button");
  without.type = "button";
  without.textContent = "Continue without it";
  without.addEventListener("click", () => void usePageOf(target, { askFrames: false }));
  resultActions.append(allow, without);
  resultActions.hidden = false;
}

/**
 * @param {chrome.tabs.Tab} target
 * @param {{ askFrames?: boolean }} [options]
 */
async function usePageOf(target, { askFrames = true } = {}) {
  busy = true;
  updateButton();
  void checkApp();
  startWorking("Reading the page…");
  try {
    let read = null;
    try {
      read = combineFrames(await readFrames(target));
    } catch {
      read = null;
    }
    if (!read) {
      stopWorking();
      show("This page can't be read.", "problem");
      return;
    }
    if (isSecurityCheck(read.page.title)) {
      stopWorking();
      show("The site is showing a security check: pass it, then press again.", "note");
      return;
    }
    if (askFrames) {
      const allowed = await Promise.all(frameSites(read.frames, read.page.url).map(async (site) => ((await chrome.permissions.contains({ origins: [site] })) ? null : site)));
      const sites = allowed.filter((site) => site !== null);
      if (sites.length > 0) {
        stopWorking();
        offerFrameSites(target, sites);
        return;
      }
    }

    let response;
    try {
      response = await fetch(`${app}/api/extension/page`, {
        method: "POST",
        headers: { ...EXTENSION_HEADERS, "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify(read.page),
      });
    } catch {
      stopWorking();
      show(`Resume Manager isn't running at ${app}.`, "problem");
      return;
    }
    if (!response.ok) {
      const refused = await response.json().catch(() => null);
      stopWorking();
      show(refused?.error ?? `Resume Manager answered ${response.status}.`, "problem");
      return;
    }

    let answer = null;
    let error = null;
    await readMessages(response, (message) => {
      if (message.type === "kind" && message.kind === "form") startWorking("Filling the form…");
      else if (message.type === "answer") answer = message;
      else if (message.type === "error") error = message.error;
    }).catch(() => {
      error = `Lost the connection to Resume Manager at ${app}.`;
    });
    stopWorking();
    if (error !== null || answer === null) {
      show(error ?? "Resume Manager gave no answer.", "problem");
      return;
    }
    if (answer.kind === "form" && answer.plan) {
      const statuses = await fillFrames(target, answer.plan.fill, read.frameOf);
      showForm(answer.plan, statuses, answer.warning);
      return;
    }
    const { text, tone } = answerMessage(answer);
    show(text, tone, answer.warning);
  } finally {
    stopWorking();
    busy = false;
    updateButton();
  }
}

usePage.addEventListener("click", () => {
  if (busy) return;
  const target = tab;
  if (!target?.id || !readablePage(target.url)) {
    show("This page can't be read: only web pages (http or https) can be used.", "problem");
    return;
  }
  // Asked in the click itself, which Chrome needs; a site allowed before isn't asked again.
  chrome.permissions.request({ origins: [sitePattern(target.url)] }).then(
    (granted) => {
      if (granted) void usePageOf(target);
      else show("The extension can't read this site until you allow it.", "problem");
    },
    () => show("This page can't be read.", "problem"),
  );
});

addressForm.addEventListener("submit", (event) => {
  event.preventDefault();
  const read = readAppAddress(addressInput.value);
  addressError.hidden = !("error" in read);
  if ("error" in read) {
    addressError.textContent = read.error;
    return;
  }
  app = read.address;
  addressInput.value = app;
  void chrome.storage.local.set({ appAddress: app }).then(checkApp);
});

chrome.tabs.onActivated.addListener(() => void trackTab());
chrome.tabs.onUpdated.addListener((_id, _change, changed) => {
  if (changed.active) void trackTab();
});
// The app may have started, or the profile changed, while the panel was hidden.
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "visible") void checkApp();
});

const stored = await chrome.storage.local.get("appAddress");
const saved = typeof stored.appAddress === "string" ? readAppAddress(stored.appAddress) : null;
app = saved && "address" in saved ? saved.address : DEFAULT_APP;
addressInput.value = app;
await trackTab();
await checkApp();
