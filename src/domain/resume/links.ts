import { hostOf } from "../posting/url";

// The links in the resume's header (F70). The template draws each link with an icon; these
// helpers only give it the text the link shows and which icon it gets.

export type LinkKind = "linkedin" | "github" | "other";

/**
 * A link as the resume shows it: the URL without its scheme, a leading `www.` and a trailing
 * `/`, so `https://www.linkedin.com/in/jane-doe/` reads `linkedin.com/in/jane-doe`.
 */
export function linkText(url: string): string {
  return url
    .trim()
    .replace(/^https?:\/\//i, "")
    .replace(/^www\./i, "")
    .replace(/\/$/, "");
}

/**
 * Which icon a link gets, chosen by its host, never its label: `linkedin.com` and `github.com`,
 * each also as `www.<host>`. Any other host, a subdomain such as `gist.github.com` included,
 * gets the generic link icon.
 */
export function linkKind(url: string): LinkKind {
  let host: string;
  try {
    host = hostOf(new URL(url.trim())).replace(/^www\./, "");
  } catch {
    return "other";
  }
  if (host === "linkedin.com") return "linkedin";
  if (host === "github.com") return "github";
  return "other";
}
