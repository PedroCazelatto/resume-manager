import { isApplicationId } from "@/domain/job-application/folder";
import { regenerateApplication } from "@/app/run";

/**
 * "Regenerate": queues a run that writes a done resume and its verification again from the current
 * profile, keeping the analysis, and archives the earlier ones just before it writes (Art. VI, F64,
 * F79). 202 with `{ runId }`; 404 for an unknown application; 409 while it can't be regenerated.
 */
export async function POST(_request: Request, context: RouteContext<"/api/applications/[id]/regenerate">): Promise<Response> {
  const { id } = await context.params;
  if (!isApplicationId(id)) return Response.json({ error: "Unknown application." }, { status: 404 });

  return regenerateApplication(id);
}
