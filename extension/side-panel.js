// The side panel (F45): shows whether Resume Manager answers and which profile is selected in it,
// and "Use this page". Pressing it asks Chrome for the site once (Art. III.2), reads the page the
// user is on, and sends it to the app only. The app's model says what the page is; a posting
// without a form becomes a resume in the app's list.

import { answerMessage, DEFAULT_APP, EXTENSION_HEADERS, formatElapsed, isSecurityCheck, readablePage, readAppAddress, sitePattern } from "./panel-logic.js";

const appStatus = document.getElementById("app-status");
const profileStatus = document.getElementById("profile-status");
const usePage = /** @type {HTMLButtonElement} */ (document.getElementById("use-page"));
const result = document.getElementById("result");
const resultText = document.getElementById("result-text");
const resultNote = document.getElementById("result-note");
const addressForm = document.getElementById("address-form");
const addressInput = /** @type {HTMLInputElement} */ (document.getElementById("address"));
const addressError = document.getElementById("address-error");

let app = DEFAULT_APP;
let busy = false;
/** The active tab of this window, kept up to date so a press can ask for its site at once. */
let tab = /** @type {chrome.tabs.Tab | null} */ (null);
let timer = /** @type {ReturnType<typeof setInterval> | null} */ (null);

/**
 * Shows what happened after a press.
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
  const started = Date.now();
  const tick = () => show(`${text} ${formatElapsed(Date.now() - started)}`, "working");
  tick();
  timer = setInterval(tick, 1000);
}

function stopWorking() {
  if (timer) clearInterval(timer);
  timer = null;
}

/** @param {chrome.tabs.Tab} target */
async function readPage(target) {
  await chrome.scripting.executeScript({ target: { tabId: target.id }, files: ["page.js"] });
  const [injection] = await chrome.scripting.executeScript({
    target: { tabId: target.id },
    func: () => /** @type {any} */ (globalThis).resumeManagerPage.read(),
  });
  return injection?.result ?? null;
}

/** @param {chrome.tabs.Tab} target */
async function usePageOf(target) {
  busy = true;
  updateButton();
  void checkApp();
  startWorking("Reading the page…");
  try {
    let page;
    try {
      page = await readPage(target);
    } catch {
      page = null;
    }
    if (!page) {
      stopWorking();
      show("This page can't be read.", "problem");
      return;
    }
    if (isSecurityCheck(page.title)) {
      stopWorking();
      show("The site is showing a security check: pass it, then press again.", "note");
      return;
    }
    let response;
    try {
      response = await fetch(`${app}/api/extension/page`, {
        method: "POST",
        headers: { ...EXTENSION_HEADERS, "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify(page),
      });
    } catch {
      stopWorking();
      show(`Resume Manager isn't running at ${app}.`, "problem");
      return;
    }
    const answer = await response.json().catch(() => null);
    stopWorking();
    if (!response.ok) {
      show(answer?.error ?? `Resume Manager answered ${response.status}.`, "problem");
      return;
    }
    const { text, tone } = answerMessage(answer);
    show(text, tone, answer?.warning);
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
