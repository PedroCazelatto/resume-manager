// The routes the browser extension calls (F45). Each needs the extension's header: a website that
// tried the same request from the user's browser would need a CORS preflight, which the app never
// approves, so only the extension, through its host permission for the app, gets through
// (Art. III.6).

export const EXTENSION_HEADER = "X-Resume-Manager";
export const EXTENSION_HEADER_VALUE = "extension";

/** The answer that refuses a request without the extension's header, or null when it has it. */
export function refuseUnlessExtension(request: Request): Response | null {
  if (request.headers.get(EXTENSION_HEADER) === EXTENSION_HEADER_VALUE) return null;
  return Response.json({ error: "Only the Resume Manager extension can call this." }, { status: 403 });
}
