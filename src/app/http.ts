import type { Outcome, Problem } from "@/use-cases/outcome";
import { profileRepository } from "@/composition/profiles";
import { readSelectedProfile } from "@/app/profiles";

// The driving side's HTTP answers (Art. V.3): the selected profile from its cookie, and a use
// case's outcome as a response.

const STATUS: Record<Problem, number> = { invalid: 400, unknown: 404, conflict: 409 };

/**
 * A use case's outcome as an HTTP response: its value as JSON with `status`, or no body when it
 * has none (204), or `{ error }` with the problem's status.
 */
export function answer<T>(outcome: Outcome<T>, status = 200): Response {
  if (!outcome.ok) return Response.json({ error: outcome.error }, { status: STATUS[outcome.problem] });
  return outcome.value === undefined ? new Response(null, { status }) : Response.json(outcome.value, { status });
}

/** The selected profile, or the response that says there is none. */
export async function selectedProfile(): Promise<{ slug: string } | { error: Response }> {
  const slug = await readSelectedProfile((await profileRepository().listProfiles()).slugs);
  return slug ? { slug } : { error: Response.json({ error: "Choose a profile first." }, { status: 400 }) };
}
