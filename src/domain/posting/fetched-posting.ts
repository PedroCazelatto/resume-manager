import type { JobDetails } from "../job-application/schemas";

/**
 * `url` is the page the text was read from, after any rewrite and redirects; `details` are the
 * job's details its HTML holds (F46).
 */
export type FetchedPosting = { ok: true; text: string; url: string; details: JobDetails } | { ok: false; reason: string };
