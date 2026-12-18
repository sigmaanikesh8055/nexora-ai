import { getWorkspace } from "@/server/workspace";
import { requireUser, fail } from "@/server/security";
export const dynamic = "force-dynamic";
// Read only. Registration and login are the only ways to start an account session.
export async function GET() {
  try {
    const user = await requireUser();
    return Response.json(await getWorkspace(user.id), {
      headers: { "Cache-Control": "private, no-store" },
    });
  } catch (error) {
    return fail(error);
  }
}
