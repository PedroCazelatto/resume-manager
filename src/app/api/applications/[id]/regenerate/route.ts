import { isApplicationId } from "@/domain/job-application/folder";
import { regenerateApplication } from "@/app/run";

/**
 * "Regenerate": queues a run that archives a done resume's analysis, resume and verification and
 * writes them again from the current profile (Art. VI, F64). 202 with `{ runId }`; 404 for an
 * unknown application; 409 while it can't be regenerated.
 */
export async function POST(_request: Request, context: RouteContext<"/api/applications/[id]/regenerate">): Promise<Response> {
  const { id } = await context.params;
  if (!isApplicationId(id)) return Response.json({ error: "Unknown application." }, { status: 404 });

  return regenerateApplication(id);
}
