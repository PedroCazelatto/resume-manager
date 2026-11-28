import type { FetchedPosting } from "../domain/posting/fetched-posting";

export type { FetchedPosting };

/**
 * Downloads a job posting's page and extracts its readable text (Art. V.10). The
 * implementation lives in src/adapters; tests use fakes. Reasons never include page text.
 */
export interface JobFetcher {
  /** `signal` is aborted when the user cancels the run. */
  fetchPosting(url: string, signal?: AbortSignal): Promise<FetchedPosting>;
}
