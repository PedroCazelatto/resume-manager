import { readHome } from "@/composition/runs";
import { selectedProfile } from "@/app/http";

/**
 * The selected profile's runs (the active one, the waiting ones in order, then the finished ones,
 * F42) and its list of resumes, read once. The open pages get the same list pushed over their
 * WebSocket each time it changes (F53).
 */
export async function GET(): Promise<Response> {
  const selected = await selectedProfile();
  if ("error" in selected) return selected.error;

  return Response.json(await readHome(selected.slug), { headers: { "Cache-Control": "no-store" } });
}
