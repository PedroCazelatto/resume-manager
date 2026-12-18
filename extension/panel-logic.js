// The side panel's pure logic (F45), tested with Vitest. The side panel (side-panel.js) does the
// rest: Chrome's APIs, the page, and the calls to the app.

/** Where Resume Manager runs unless the user changes it. */
export const DEFAULT_APP = "http://localhost:3000";

/** The header every call to the app carries: the app's extension routes refuse any request without it (Art. III.6). */
export const EXTENSION_HEADERS = { "X-Resume-Manager": "extension" };

const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1"]);

/**
 * The app's address as typed by the user, or why it can't be used. The extension may only talk
 * to the app on this computer (its host permissions cover localhost and 127.0.0.1 only).
 * @param {string} input
 * @returns {{ address: string } | { error: string }}
 */
export function readAppAddress(input) {
  const text = (input ?? "").trim();
  let url;
  try {
    url = new URL(text);
  } catch {
    return { error: "Type the app's address, such as http://localhost:3000." };
  }
  if (url.protocol !== "http:" || !LOCAL_HOSTS.has(url.hostname)) {
    return { error: "The address must be Resume Manager on this computer: http://localhost or http://127.0.0.1, with its port." };
  }
  return { address: url.origin };
}

/**
 * Whether the extension can read this tab's page: only web pages, never the browser's own.
 * @param {string | undefined} url
 */
export function readablePage(url) {
  if (!url) return false;
  try {
    const { protocol } = new URL(url);
    return protocol === "http:" || protocol === "https:";
  } catch {
    return false;
  }
}

/**
 * The permission Chrome asks the user for, once per site: every page of the page's host.
 * @param {string} url
 */
export function sitePattern(url) {
  const { protocol, hostname } = new URL(url);
  return `${protocol}//${hostname}/*`;
}

const SECURITY_TITLES = ["security check", "blocked", "just a moment"];

/**
 * Whether the page is a security check or a block instead of the job (Indeed, Cloudflare). Such
 * a page is never sent to the model or used as a posting.
 * @param {string | undefined} title
 */
export function isSecurityCheck(title) {
  const lower = (title ?? "").toLowerCase();
  return SECURITY_TITLES.some((words) => lower.includes(words));
}

/**
 * Time spent, as the app shows it: 00m12s (F36).
 * @param {number} ms
 */
export function formatElapsed(ms) {
  const seconds = Math.max(0, Math.floor(ms / 1000));
  const minutes = Math.floor(seconds / 60);
  return `${String(minutes).padStart(2, "0")}m${String(seconds % 60).padStart(2, "0")}s`;
}

/**
 * What the side panel says after the app answered "Use this page", when the answer is a posting or
 * neither. A form's answers are shown by `formSummary`.
 * @param {{ kind?: string, runId?: string, error?: string }} answer
 * @returns {{ text: string, tone: "done" | "problem" | "note" }}
 */
export function answerMessage(answer) {
  if (answer?.kind === "posting") {
    return answer.runId ? { text: "Added to the list of resumes.", tone: "done" } : { text: answer.error ?? "The resume wasn't added.", tone: "problem" };
  }
  if (answer?.kind === "form") return { text: answer.error ?? "The form wasn't filled.", tone: "problem" };
  if (answer?.kind === "other") return { text: "This page doesn't look like a job posting or an application form.", tone: "note" };
  return { text: "The app gave an answer the extension can't read.", tone: "problem" };
}

/** The smallest frame worth asking about: smaller ones are trackers and buttons, not forms. */
const FORM_FRAME = { width: 200, height: 100 };

/**
 * The other sites whose frames the page shows big enough to hold a form (F77): Chrome must allow
 * each before the extension can read and fill its fields.
 * @param {Array<{ src: string, width: number, height: number }> | undefined} frames
 * @param {string} pageUrl
 */
export function frameSites(frames, pageUrl) {
  const page = sitePattern(pageUrl);
  const sites = new Set();
  for (const frame of frames ?? []) {
    if (!readablePage(frame.src) || frame.width < FORM_FRAME.width || frame.height < FORM_FRAME.height) continue;
    const site = sitePattern(frame.src);
    if (site !== page) sites.add(site);
  }
  return [...sites];
}

/**
 * The host a site pattern names, for the side panel's words.
 * @param {string} pattern
 */
export function siteName(pattern) {
  return pattern.replace(/^https?:\/\//, "").replace(/\/\*$/, "");
}

/**
 * One page from what each frame read (F77): the top frame's address, title and text, and every
 * frame's fields numbered again in one list, with where each came from, so it can be filled there.
 * @param {Array<{ frameId: number, result?: any }>} results
 * @returns {{ page: { url: string, title: string, text: string, fields: any[] }, frameOf: Record<number, { frameId: number, field: number }>, frames: any[] } | null}
 */
export function combineFrames(results) {
  const read = results.filter((entry) => entry?.result).sort((a, b) => a.frameId - b.frameId);
  const top = read.find((entry) => entry.frameId === 0)?.result;
  if (!top) return null;
  const fields = [];
  /** @type {Record<number, { frameId: number, field: number }>} */
  const frameOf = {};
  for (const { frameId, result } of read) {
    for (const field of result.fields ?? []) {
      const id = fields.length;
      fields.push({ ...field, id });
      frameOf[id] = { frameId, field: field.id };
    }
  }
  return { page: { url: top.url, title: top.title, text: top.text, fields }, frameOf, frames: top.frames ?? [] };
}

/**
 * The answers to put into each frame, with each frame's own field numbers.
 * @param {Array<{ field: number, kind: string, value: string | boolean }>} items
 * @param {Record<number, { frameId: number, field: number }>} frameOf
 * @returns {Map<number, Array<{ field: number, kind: string, value: string | boolean }>>}
 */
export function itemsByFrame(items, frameOf) {
  const byFrame = new Map();
  for (const item of items) {
    const where = frameOf[item.field];
    if (!where) continue;
    const list = byFrame.get(where.frameId) ?? [];
    list.push({ field: where.field, kind: item.kind, value: item.value });
    byFrame.set(where.frameId, list);
  }
  return byFrame;
}

/**
 * How an answer reads in the side panel.
 * @param {string | boolean | null} value
 */
export function shownValue(value) {
  if (value === true) return "Yes";
  if (value === false) return "No";
  return value ?? "";
}

/**
 * Where a filled answer comes from (F77).
 * @param {{ answer: "profile" | "written", sources: string[] }} item
 */
export function sourceLine(item) {
  const files = item.sources.join(", ");
  return item.answer === "written" ? `Written by the model from ${files}` : `From your profile: ${files}`;
}

/**
 * What the side panel lists after a form was filled: the plan the app sent, with what the page
 * did with each answer (`statuses`, by field number).
 * @param {{ fill: any[], notInProfile: any[], notAnswered: any[], byHand: any[], leftAlone: any[] }} plan
 * @param {Record<number, "filled" | "left" | "missing">} statuses
 */
export function formSummary(plan, statuses) {
  const filled = plan.fill.filter((item) => statuses[item.field] === "filled");
  const leftSince = plan.fill.filter((item) => statuses[item.field] === "left").map(({ field, label }) => ({ field, label }));
  const missing = plan.fill.filter((item) => statuses[item.field] !== "filled" && statuses[item.field] !== "left").map(({ field, label }) => ({ field, label }));
  const headline =
    filled.length > 0
      ? { text: `Filled ${filled.length} ${filled.length === 1 ? "field" : "fields"}. Check the page, then send the form yourself.`, tone: "done" }
      : { text: "No field was filled.", tone: "note" };
  return {
    headline,
    filled,
    notInProfile: plan.notInProfile,
    notAnswered: plan.notAnswered,
    byHand: plan.byHand,
    leftAlone: [...plan.leftAlone, ...leftSince],
    missing,
  };
}
