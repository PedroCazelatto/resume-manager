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
 * What the side panel says after the app answered "Use this page".
 * @param {{ kind?: string, runId?: string, error?: string }} answer
 * @returns {{ text: string, tone: "done" | "problem" | "note" }}
 */
export function answerMessage(answer) {
  if (answer?.kind === "posting") {
    return answer.runId ? { text: "Added to the list of resumes.", tone: "done" } : { text: answer.error ?? "The resume wasn't added.", tone: "problem" };
  }
  if (answer?.kind === "form") return { text: "This page is an application form. Filling forms isn't available yet.", tone: "note" };
  if (answer?.kind === "other") return { text: "This page doesn't look like a job posting or an application form.", tone: "note" };
  return { text: "The app gave an answer the extension can't read.", tone: "problem" };
}
