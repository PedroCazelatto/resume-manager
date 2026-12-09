// The links in the resume's header (F70, F74). The template draws each link, without an icon;
// this helper gives it the text the link shows.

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
