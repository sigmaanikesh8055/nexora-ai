import { z } from "zod";
import {
  requireUser,
  readBody,
  fail,
  limit,
  AppError,
} from "@/server/security";
import { collectEvidence } from "@/server/ai/evidence";
import { applyProposal } from "@/server/ai/turns";
import { providerStatus } from "@/server/ai/providers";
import { intelligenceScopes, periodPresets } from "@/lib/intelligence";
export const dynamic = "force-dynamic";
// A local evidence inspection does not contact a provider or consume an AI allowance.
export async function GET(req: Request) {
  try {
    const u = await requireUser();
    await limit("evidence:" + u.id, 60);
    const params = z
      .object({
        scope: z.enum(intelligenceScopes).default("business"),
        period: z.enum(periodPresets).default("month"),
        projectId: z.string().min(1).max(100).optional(),
        lessonId: z.string().min(1).max(100).optional(),
      })
      .strict()
      .parse(Object.fromEntries(new URL(req.url).searchParams));
    if (
      (params.projectId && params.scope !== "personal") ||
      (params.lessonId && params.scope !== "learning")
    )
      throw new AppError(
        "Selected record does not belong to the requested scope.",
      );
    const { snapshot } = await collectEvidence(u.id, params, "local");
    return Response.json(
      { snapshot, provider: providerStatus() },
      { headers: { "Cache-Control": "private, no-store" } },
    );
  } catch (e) {
    return fail(e);
  }
}
export async function POST(req: Request) {
  try {
    const u = await requireUser();
    await limit("intelligence-review:" + u.id, 30);
    const b = z
      .object({
        messageId: z.string().uuid(),
        reviewKey: z.string().regex(/^[a-f0-9]{64}$/),
        decision: z.enum(["confirm", "dismiss"]),
        confirmed: z.boolean(),
      })
      .strict()
      .parse(await readBody(req, 2500));
    if (b.decision === "confirm" && b.confirmed !== true)
      throw new AppError(
        "Review and explicitly confirm this exact draft first.",
      );
    return Response.json(
      await applyProposal(u.id, b.messageId, b.reviewKey, b.decision),
    );
  } catch (e) {
    return fail(e);
  }
}
