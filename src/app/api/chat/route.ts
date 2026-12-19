import { randomUUID } from "node:crypto";
import { z } from "zod";
import { and, eq, desc } from "drizzle-orm";
import { db } from "@/db";
import {
  conversations,
  messages,
  usage,
  intelligenceResponses,
  profiles,
} from "@/db/schema";
import {
  readBody,
  requireUser,
  fail,
  AppError,
  limit,
} from "@/server/security";
import { collectEvidence } from "@/server/ai/evidence";
import {
  getProvider,
  type ProviderUsage,
  type ProviderMessage,
} from "@/server/ai/providers";
import { requestedIntent, validateAnswer } from "@/server/ai/contract";
import {
  reserveTurn,
  threadHistory,
  publicDetail,
  reviewFingerprint,
} from "@/server/ai/turns";
import { intelligenceScopes, periodPresets } from "@/lib/intelligence";
export const dynamic = "force-dynamic";
export const maxDuration = 90;
const bodySchema = z
  .object({
    prompt: z.string().trim().min(1, "Enter a question.").max(10000),
    scope: z.enum(intelligenceScopes).default("personal"),
    period: z.enum(periodPresets).default("month"),
    intent: z.enum(["answer", "task", "report"]).default("answer"),
    requestId: z.string().uuid().optional(),
    conversationId: z.string().min(1).max(100).optional(),
    projectId: z.string().min(1).max(100).optional(),
    lessonId: z.string().min(1).max(100).optional(),
    document: z
      .object({
        name: z
          .string()
          .min(1)
          .max(200)
          .regex(/\.(txt|md|csv)$/i),
        content: z
          .string()
          .min(1)
          .max(60000)
          .refine(
            (s) =>
              Buffer.byteLength(s, "utf8") <= 60000 && !s.includes("\u0000"),
            "Attach readable text under 60 KB.",
          ),
      })
      .strict()
      .optional(),
  })
  .strict()
  .refine(
    (b) =>
      (!b.projectId || b.scope === "personal") &&
      (!b.lessonId || b.scope === "learning"),
    "Selected record does not belong to this workspace scope.",
  );
export async function GET(req: Request) {
  try {
    const user = await requireUser();
    await limit("chat-read:" + user.id, 100);
    const url = new URL(req.url),
      id = z.string().min(1).max(100).parse(url.searchParams.get("id"));
    const [thread] = await db
      .select({
        id: conversations.id,
        title: conversations.title,
        scope: conversations.scope,
      })
      .from(conversations)
      .where(and(eq(conversations.userId, user.id), eq(conversations.id, id)))
      .limit(1);
    if (!thread) throw new AppError("Conversation not found.", 404);
    const rows = await db
      .select({
        message: {
          id: messages.id,
          role: messages.role,
          content: messages.content,
          createdAt: messages.createdAt,
          mode: messages.mode,
        },
        detail: intelligenceResponses,
      })
      .from(messages)
      .leftJoin(
        intelligenceResponses,
        and(
          eq(intelligenceResponses.messageId, messages.id),
          eq(intelligenceResponses.userId, user.id),
          eq(intelligenceResponses.conversationId, id),
        ),
      )
      .where(and(eq(messages.userId, user.id), eq(messages.conversationId, id)))
      .orderBy(desc(messages.createdAt), desc(messages.id))
      .limit(101);
    return Response.json(
      {
        thread,
        hasEarlier: rows.length > 100,
        messages: rows
          .slice(0, 100)
          .reverse()
          .map((r) => ({
            ...r.message,
            details: r.detail ? publicDetail(r.detail) : null,
          })),
      },
      { headers: { "Cache-Control": "private, no-store" } },
    );
  } catch (e) {
    return fail(e);
  }
}
export async function POST(req: Request) {
  try {
    const user = await requireUser();
    const provider = getProvider();
    await limit("chat:" + user.id, 12);
    const b = bodySchema.parse(await readBody(req, 140000));
    // The client supplies a lens, never a user/tenant identity, SQL, record contents, or tool permissions.
    const { snapshot, memory, level } = await collectEvidence(
      user.id,
      b,
      "provider",
    );
    const intent = requestedIntent(b.prompt, b.intent);
    const cid = b.conversationId || randomUUID();
    const history = b.conversationId
      ? await threadHistory(user.id, b.conversationId, b.scope, snapshot.shared)
      : [];
    const payload = {
      question: b.prompt,
      requestedIntent: intent,
      workspaceScope: b.scope,
      reportingPeriod: snapshot.period,
      workspaceSharing: snapshot.shared,
      evidence: snapshot,
      memory,
      learnerLevel: level,
      attachment: b.document || null,
    };
    const providerMessages: ProviderMessage[] = [
      ...history,
      { role: "user", content: JSON.stringify(payload) },
    ];
    if (providerMessages.reduce((n, m) => n + m.content.length, 0) > 110000)
      throw new AppError(
        "The selected document and conversation are too long. Shorten the document or start a new chat.",
        413,
      );
    const reservation = await reserveTurn(user.id, b.requestId || randomUUID());
    const userMessageId = randomUUID(),
      assistantId = randomUUID();
    const startedAt = new Date();
    const stop = new AbortController();
    const signal = AbortSignal.any([
      req.signal,
      stop.signal,
      AbortSignal.timeout(70000),
    ]);
    let connected = true;
    const stream = new ReadableStream<Uint8Array>({
      async start(controller) {
        const encoder = new TextEncoder();
        const send = (event: object) => {
          if (!connected) return;
          try {
            controller.enqueue(encoder.encode(JSON.stringify(event) + "\n"));
          } catch {
            connected = false;
            stop.abort();
          }
        };
        let tokens: ProviderUsage = { input: null, output: null },
          committed = false;
        try {
          send({ stage: "Reading authorized context" });
          if (snapshot.shared) {
            const [consent] = await db
              .select({ prefs: profiles.prefs })
              .from(profiles)
              .where(eq(profiles.userId, user.id))
              .limit(1);
            if (!consent?.prefs.aiContext)
              throw new AppError(
                "Workspace sharing changed. Review context and send again.",
                409,
              );
          }
          send({ stage: "Preparing a sourced answer" });
          const completion = await provider.generate(providerMessages, signal);
          tokens = completion.tokens;
          signal.throwIfAborted();
          send({ stage: "Validating sources and calculations" });
          const answer = validateAnswer(completion.raw, snapshot, intent);
          const now = new Date(Math.max(Date.now(), startedAt.getTime() + 1));
          const reviewKey = answer.draft
            ? reviewFingerprint(user.id, assistantId, answer.draft)
            : null;
          const details = await db.transaction(async (tx) => {
            if (b.conversationId) {
              const [thread] = await tx
                .select({ id: conversations.id })
                .from(conversations)
                .where(
                  and(
                    eq(conversations.userId, user.id),
                    eq(conversations.id, cid),
                    eq(conversations.scope, b.scope),
                  ),
                )
                .limit(1)
                .for("share");
              if (!thread)
                throw new AppError(
                  "This conversation is no longer available.",
                  409,
                );
            } else {
              await tx.insert(conversations).values({
                id: cid,
                userId: user.id,
                scope: b.scope,
                title: b.prompt.slice(0, 65),
              });
            }
            await tx.insert(messages).values([
              {
                id: userMessageId,
                userId: user.id,
                conversationId: cid,
                role: "user",
                content:
                  b.prompt +
                  (b.document ? "\n\nAttached: " + b.document.name : ""),
                mode: "live",
                createdAt: startedAt,
              },
              {
                id: assistantId,
                userId: user.id,
                conversationId: cid,
                role: "assistant",
                content: answer.content,
                mode: "live",
                createdAt: now,
              },
            ]);
            const [receipt] = await tx
              .insert(intelligenceResponses)
              .values({
                userId: user.id,
                conversationId: cid,
                userMessageId,
                messageId: assistantId,
                provider: provider.name,
                model: provider.model,
                snapshot: answer.snapshot,
                blocks: answer.blocks,
                draft: answer.draft,
                approval: answer.draft ? "pending" : "none",
                reviewKey,
                expiresAt: answer.draft
                  ? new Date(now.getTime() + 3600000)
                  : null,
                createdAt: now,
              })
              .returning();
            const [accounted] = await tx
              .update(usage)
              .set({
                inputTokens: tokens.input,
                outputTokens: tokens.output,
                metering:
                  tokens.input !== null && tokens.output !== null
                    ? "reported"
                    : "unreported",
                requestState: "completed",
              })
              .where(
                and(
                  eq(usage.id, reservation),
                  eq(usage.userId, user.id),
                  eq(usage.requestState, "pending"),
                ),
              )
              .returning({ id: usage.id });
            if (!accounted)
              throw new AppError(
                "The request reservation expired. No response was saved.",
                409,
              );
            return publicDetail(receipt);
          });
          committed = true;
          // Forward verified output only. Untrusted partial JSON is never displayed as a finished financial answer.
          send({ text: answer.content, details, id: assistantId, done: true });
        } catch (error) {
          if (!committed)
            await db
              .update(usage)
              .set({
                mode: "failed",
                requestState: "failed",
                metering:
                  tokens.input !== null && tokens.output !== null
                    ? "reported"
                    : "unreported",
                inputTokens: tokens.input,
                outputTokens: tokens.output,
              })
              .where(
                and(
                  eq(usage.id, reservation),
                  eq(usage.userId, user.id),
                  eq(usage.requestState, "pending"),
                ),
              );
          send({
            error:
              error instanceof AppError
                ? error.message
                : signal.aborted
                  ? "The request was interrupted or timed out. No unverified answer was saved."
                  : "The response could not be completed. No unverified answer or action was saved.",
          });
        } finally {
          if (connected) {
            try {
              controller.close();
            } catch {
              /* detached client */
            }
          }
          connected = false;
        }
      },
      cancel() {
        connected = false;
        stop.abort();
      },
    });
    return new Response(stream, {
      headers: {
        "Content-Type": "application/x-ndjson; charset=utf-8",
        "Cache-Control": "private, no-store",
        "X-Conversation-Id": cid,
        "X-Nexora-Mode": "live",
        "X-Accel-Buffering": "no",
      },
    });
  } catch (error) {
    return fail(error);
  }
}
