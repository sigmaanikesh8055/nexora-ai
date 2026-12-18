import "server-only";
import { randomUUID } from "node:crypto";
import { and, eq, gte, lt, count, desc, sql } from "drizzle-orm";
import { db } from "@/db";
import {
  conversations,
  messages,
  usage,
  intelligenceResponses,
  subscriptions,
  plans,
  notes,
  tasks,
} from "@/db/schema";
import { AppError, hash } from "@/server/security";
import { draftSchema } from "./contract";
import type { ProviderMessage } from "./providers";
import type {
  ActionDraft,
  IntelligenceScope,
  TurnDetails,
} from "@/lib/intelligence";
export function reviewFingerprint(
  owner: string,
  messageId: string,
  draft: ActionDraft,
) {
  return hash(
    JSON.stringify([
      owner,
      messageId,
      draft.kind,
      draft.title,
      draft.body,
      draft.date,
    ]),
  );
}
export function publicDetail(
  row: typeof intelligenceResponses.$inferSelect,
): TurnDetails {
  return {
    messageId: row.messageId,
    provider: row.provider,
    model: row.model,
    snapshot: row.snapshot,
    blocks: row.blocks,
    draft: row.draft,
    reviewKey: row.reviewKey,
    approval: row.approval as TurnDetails["approval"],
    resultId: row.resultId,
    expiresAt: row.expiresAt?.toISOString() || null,
  };
}
export async function reserveTurn(owner: string, requestId: string) {
  const id = hash(owner + ":intelligence:" + requestId);
  const month = new Date();
  month.setUTCDate(1);
  month.setUTCHours(0, 0, 0, 0);
  await db.transaction(async (tx) => {
    await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${owner}))`);
    await tx
      .update(usage)
      .set({ mode: "failed", requestState: "interrupted" })
      .where(
        and(
          eq(usage.userId, owner),
          eq(usage.requestState, "pending"),
          lt(usage.createdAt, new Date(Date.now() - 180000)),
        ),
      );
    const [plan] = await tx
      .select({ limit: plans.limit })
      .from(subscriptions)
      .innerJoin(plans, eq(plans.id, subscriptions.planId))
      .where(eq(subscriptions.userId, owner));
    if (!plan) throw new AppError("No account allowance is available.", 403);
    const [n] = await tx
      .select({
        total: sql<number>`count(*) filter(where ${usage.mode}='live')::int`,
        attempts: count(),
        pending: sql<number>`count(*) filter(where ${usage.requestState}='pending')::int`,
      })
      .from(usage)
      .where(and(eq(usage.userId, owner), gte(usage.createdAt, month)));
    if (n.total >= plan.limit)
      throw new AppError(
        "Monthly AI allowance reached. Local reports remain available.",
        429,
      );
    // Even invalid provider output can consume upstream tokens. Bound total dispatches, not only successes.
    const attemptCap =
      plan.limit + Math.max(5, Math.min(20, Math.ceil(plan.limit * 0.2)));
    if (n.attempts >= attemptCap)
      throw new AppError(
        "Monthly provider attempt limit reached. Local reports remain available.",
        429,
      );
    if (n.pending >= 2)
      throw new AppError(
        "Two AI requests are already running. Please wait for one to finish.",
        429,
      );
    const [r] = await tx
      .insert(usage)
      .values({
        id,
        userId: owner,
        mode: "live",
        requestState: "pending",
        metering: "unreported",
      })
      .onConflictDoNothing()
      .returning({ id: usage.id });
    if (!r)
      throw new AppError(
        "This request has already been received. Check conversation history before retrying.",
        409,
      );
  });
  return id;
}
export async function threadHistory(
  owner: string,
  id: string,
  scope: IntelligenceScope,
  shared: boolean,
): Promise<ProviderMessage[]> {
  const [thread] = await db
    .select({ scope: conversations.scope })
    .from(conversations)
    .where(and(eq(conversations.id, id), eq(conversations.userId, owner)))
    .limit(1);
  if (!thread) throw new AppError("Conversation not found.", 404);
  if (thread.scope !== scope)
    throw new AppError(
      "This conversation belongs to another workspace scope. Start a new conversation to switch.",
      409,
    );
  // A turn created with workspace sharing on is not resent when consent is off.
  // Legacy turns lack consent provenance: readable to the owner, never silently resent.
  const pairs = await db
    .select({
      questionId: intelligenceResponses.userMessageId,
      answerId: intelligenceResponses.messageId,
      asOf: intelligenceResponses.createdAt,
      approval: intelligenceResponses.approval,
    })
    .from(intelligenceResponses)
    .where(
      and(
        eq(intelligenceResponses.userId, owner),
        eq(intelligenceResponses.conversationId, id),
        sql`(${intelligenceResponses.snapshot}->>'shared')::boolean = ${shared}`,
      ),
    )
    .orderBy(desc(intelligenceResponses.createdAt))
    .limit(6);
  const out: ProviderMessage[] = [];
  let remaining = 10000;
  for (const pair of pairs) {
    const records = await db
      .select({
        id: messages.id,
        role: messages.role,
        content: messages.content,
      })
      .from(messages)
      .where(
        and(
          eq(messages.userId, owner),
          eq(messages.conversationId, id),
          sql`${messages.id} in (${pair.questionId},${pair.answerId})`,
        ),
      );
    const q = records.find((r) => r.id === pair.questionId),
      a = records.find((r) => r.id === pair.answerId);
    if (!q || !a) continue;
    const question = q.content.slice(0, 1100),
      answer = a.content.slice(0, 2000);
    if (question.length + answer.length > remaining) break;
    remaining -= question.length + answer.length;
    out.unshift(
      { role: "user", content: question },
      {
        role: "assistant",
        content: `Previous answer as of ${pair.asOf.toISOString()}. Draft state: ${pair.approval}. Treat historical figures as historical, not current.\n${answer}`,
      },
    );
  }
  return out;
}
export async function applyProposal(
  owner: string,
  id: string,
  key: string,
  decision: "confirm" | "dismiss",
) {
  return db.transaction(async (tx) => {
    const [turn] = await tx
      .select()
      .from(intelligenceResponses)
      .where(
        and(
          eq(intelligenceResponses.messageId, id),
          eq(intelligenceResponses.userId, owner),
        ),
      )
      .limit(1)
      .for("update");
    if (!turn?.draft || !turn.reviewKey || turn.reviewKey !== key)
      throw new AppError("Proposal not found in your workspace.", 404);
    if (reviewFingerprint(owner, id, draftSchema.parse(turn.draft)) !== key)
      throw new AppError(
        "The stored draft differs from the reviewed version. Request a fresh draft.",
        409,
      );
    if (turn.approval === "confirmed") {
      if (decision !== "confirm")
        throw new AppError("This proposal was already confirmed.", 409);
      return { detail: publicDetail(turn), alreadyApplied: true };
    }
    if (turn.approval === "dismissed") {
      if (decision === "dismiss")
        return { detail: publicDetail(turn), alreadyApplied: true };
      throw new AppError(
        "This proposal was dismissed. Nothing was created.",
        409,
      );
    }
    if (
      turn.approval !== "pending" ||
      !turn.expiresAt ||
      turn.expiresAt.getTime() < Date.now()
    )
      throw new AppError(
        "This draft has expired. Ask for a fresh draft before creating a record.",
        410,
      );
    let resultId: string | null = null;
    if (decision === "confirm") {
      const draft = draftSchema.parse(turn.draft);
      resultId = randomUUID();
      const table = draft.kind === "task" ? tasks : notes;
      await tx.insert(table).values({
        id: resultId,
        userId: owner,
        title: draft.title,
        body: draft.body,
        status: draft.kind === "task" ? "Open" : "Active",
        date: draft.date,
        category:
          draft.kind === "report"
            ? "Intelligence report"
            : turn.snapshot.scope === "business"
              ? "Business"
              : turn.snapshot.scope === "learning"
                ? "Learning"
                : "Personal",
        meta: {
          sourceMessageId: turn.messageId,
          createdBy: "Confirmed intelligence draft",
          snapshotAt: turn.snapshot.asOf,
        },
      });
    }
    const [updated] = await tx
      .update(intelligenceResponses)
      .set({
        approval: decision === "confirm" ? "confirmed" : "dismissed",
        resultId,
      })
      .where(
        and(
          eq(intelligenceResponses.messageId, id),
          eq(intelligenceResponses.userId, owner),
        ),
      )
      .returning();
    return { detail: publicDetail(updated), alreadyApplied: false };
  });
}
