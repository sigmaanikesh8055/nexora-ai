import { z } from "zod";
import { businessPeriods } from "@/lib/business";
import { fail, limit, readBody, requireUser } from "@/server/security";
import { executeBusiness } from "@/server/business/commands";
import { performance, businessList } from "@/server/business/queries";
export const dynamic = "force-dynamic";
export async function GET(req: Request) {
  try {
    const u = await requireUser();
    await limit("business-read:" + u.id, 180);
    const q = z
      .object({
        view: z
          .enum([
            "performance",
            "suppliers",
            "purchases",
            "returns",
            "movements",
            "audit",
          ])
          .default("performance"),
        period: z.enum(businessPeriods).default("month"),
        page: z.coerce.number().int().min(1).max(100000).default(1),
        q: z.string().trim().max(150).default(""),
        productId: z.string().min(1).max(100).optional(),
      })
      .strict()
      .parse(Object.fromEntries(new URL(req.url).searchParams));
    return Response.json(
      q.view === "performance"
        ? await performance(u.id, q.period)
        : await businessList(u.id, q.view, q.page, q.q, q.productId),
      { headers: { "Cache-Control": "private, no-store" } },
    );
  } catch (err) {
    return fail(err);
  }
}
export async function POST(req: Request) {
  try {
    const u = await requireUser();
    await limit("business-command:" + u.id, 100);
    const input = z
      .object({ requestId: z.string().uuid(), command: z.unknown() })
      .strict()
      .parse(await readBody(req, 18000));
    return Response.json(
      await executeBusiness(u.id, input.requestId, input.command),
    );
  } catch (err) {
    return fail(err);
  }
}
