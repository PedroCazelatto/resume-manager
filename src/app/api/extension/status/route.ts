import { refuseUnlessExtension } from "@/app/extension";
import { readSelectedProfile } from "@/app/profiles";
import { profileRepository } from "@/composition/profiles";

/**
 * What the extension's side panel shows at the top (F45): that the app answers, and the profile
 * selected in the app, by its name as the profile picker shows it, or null when none is.
 */
export async function GET(request: Request): Promise<Response> {
  const refused = refuseUnlessExtension(request);
  if (refused) return refused;
  const profile = await readSelectedProfile((await profileRepository().listProfiles()).slugs);
  return Response.json({ profile }, { headers: { "Cache-Control": "no-store" } });
}
