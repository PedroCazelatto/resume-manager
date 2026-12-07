import { isApplicationId } from "@/domain/job-application/folder";
import { verifyAgain } from "@/app/run";

/**
 * The Verification card's button: queues "Fix and verify again" while failures are open, otherwise
 * "Verify again" (Art. II.5, F15, F17, F42, F68).
 */
export async function POST(
  _request: Request,
  context: RouteContext<"/api/applications/[id]/verification">,
): Promise<Response> {
  const { id } = await context.params;
  if (!isApplicationId(id)) return Response.json({ error: "Unknown application." }, { status: 404 });

  return verifyAgain(id);
}
