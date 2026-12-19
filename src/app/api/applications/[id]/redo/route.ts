import { isApplicationId } from "@/domain/job-application/folder";
import { redoApplication } from "@/app/run";

/**
 * "Redo" or "Restart from here" on a step of a resume (`{ step, after }`, F79): queues the run
 * that redoes it, alone or with the steps after it. 202 with `{ runId }`; 400 when the body names
 * no step; 404 for an unknown application; 409 while it can't be redone.
 */
export async function POST(request: Request, context: RouteContext<"/api/applications/[id]/redo">): Promise<Response> {
  const { id } = await context.params;
  if (!isApplicationId(id)) return Response.json({ error: "Unknown application." }, { status: 404 });
  const body: unknown = await request.json().catch(() => null);
  return redoApplication(id, body);
}
