import "server-only";
import { AppError } from "@/server/security";
import { answerSchema, SYSTEM_INSTRUCTIONS } from "./contract";
export type ProviderMessage = { role: "user" | "assistant"; content: string };
export type ProviderUsage = { input: number | null; output: number | null };
export type ProviderResult = { raw: string; tokens: ProviderUsage };
export interface IntelligenceProvider {
  readonly name: "OpenAI" | "Anthropic";
  readonly model: string;
  generate(
    messages: ProviderMessage[],
    signal: AbortSignal,
  ): Promise<ProviderResult>;
}
export function providerStatus() {
  const id = (process.env.AI_PROVIDER || "openai").toLowerCase();
  if (id === "anthropic")
    return {
      configured:
        !!process.env.ANTHROPIC_API_KEY?.trim() &&
        !!process.env.ANTHROPIC_MODEL?.trim(),
      name: "Anthropic" as const,
      model: process.env.ANTHROPIC_MODEL?.trim() || "",
    };
  return {
    configured: id === "openai" && !!process.env.OPENAI_API_KEY?.trim(),
    name: "OpenAI" as const,
    model: process.env.OPENAI_MODEL?.trim() || "gpt-4o-mini",
  };
}
const unavailable = () =>
  new AppError(
    "AI chat is not configured. No message was sent and no AI usage was recorded. Workspace reports remain available.",
    503,
  );
const incomplete = () =>
  new AppError(
    "The provider response was incomplete. No partial answer or action was saved.",
    502,
  );
const tokenCount = (v: unknown): number | null =>
  typeof v === "number" && Number.isSafeInteger(v) && v >= 0 && v <= 2147483647
    ? v
    : null;
async function* frames(res: Response) {
  if (!res.ok || !res.body) {
    await res.body?.cancel().catch(() => {});
    throw new AppError(
      res.status === 429
        ? "The provider is busy or its allowance is exhausted. Please try again later."
        : "The AI provider could not complete the request. Check the server configuration or try again later.",
      res.status === 429 ? 429 : 502,
    );
  }
  const reader = res.body.getReader();
  const decode = new TextDecoder();
  let buffer = "",
    bytes = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      bytes += value.byteLength;
      if (bytes > 1500000) throw incomplete();
      buffer += decode.decode(value, { stream: true });
      buffer = buffer.replace(/\r\n/g, "\n");
      let split: number;
      while ((split = buffer.indexOf("\n\n")) !== -1) {
        const lines = buffer.slice(0, split).split("\n");
        buffer = buffer.slice(split + 2);
        const data = lines
          .filter((l) => l.startsWith("data:"))
          .map((l) => l.slice(5).trimStart())
          .join("\n");
        if (data) yield data;
      }
    }
    if (buffer.trim()) throw incomplete();
  } finally {
    await reader.cancel().catch(() => {});
    reader.releaseLock();
  }
}
function bounded(raw: string) {
  if (raw.length > 35000)
    throw new AppError(
      "The answer exceeded the verified response size. Ask a narrower question.",
      422,
    );
  return raw;
}
export function getProvider(): IntelligenceProvider {
  const config = providerStatus();
  if (!config.configured) throw unavailable();
  const { name, model } = config;
  if (name === "Anthropic")
    return {
      name,
      model,
      async generate(messages, signal) {
        const res = await fetch("https://api.anthropic.com/v1/messages", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "x-api-key": process.env.ANTHROPIC_API_KEY!,
            "anthropic-version": "2023-06-01",
          },
          body: JSON.stringify({
            model,
            system: SYSTEM_INSTRUCTIONS,
            messages,
            max_tokens: 2200,
            stream: true,
            output_config: {
              format: { type: "json_schema", schema: answerSchema },
            },
          }),
          signal,
          cache: "no-store",
          redirect: "error",
        });
        let raw = "",
          reason = "",
          ended = false;
        let input: number | null = null,
          output: number | null = null;
        for await (const frame of frames(res)) {
          const d = JSON.parse(frame);
          if (d.type === "error") throw incomplete();
          if (d.type === "message_start")
            input = tokenCount(d.message?.usage?.input_tokens);
          if (
            d.type === "content_block_delta" &&
            d.delta?.type === "text_delta"
          )
            raw = bounded(raw + d.delta.text);
          if (d.type === "message_delta") {
            reason = d.delta?.stop_reason || reason;
            output = tokenCount(d.usage?.output_tokens) ?? output;
          }
          if (d.type === "message_stop") {
            ended = true;
            break;
          }
        }
        if (!ended || reason !== "end_turn" || !raw) throw incomplete();
        return { raw, tokens: { input, output } };
      },
    };
  return {
    name,
    model,
    async generate(messages, signal) {
      const res = await fetch("https://api.openai.com/v1/chat/completions", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${process.env.OPENAI_API_KEY}`,
        },
        body: JSON.stringify({
          model,
          messages: [
            { role: "system", content: SYSTEM_INSTRUCTIONS },
            ...messages,
          ],
          stream: true,
          stream_options: { include_usage: true },
          store: false,
          max_completion_tokens: 2200,
          response_format: {
            type: "json_schema",
            json_schema: {
              name: "nexora_evidence_answer",
              strict: true,
              schema: answerSchema,
            },
          },
        }),
        signal,
        cache: "no-store",
        redirect: "error",
      });
      let raw = "",
        ended = false,
        reason = "";
      let input: number | null = null,
        output: number | null = null;
      for await (const frame of frames(res)) {
        if (frame === "[DONE]") {
          ended = true;
          break;
        }
        const d = JSON.parse(frame);
        if (d.error) throw incomplete();
        const choice = d.choices?.[0];
        if (choice?.delta?.refusal)
          throw new AppError(
            "The provider declined this request. Try a different question.",
            422,
          );
        if (typeof choice?.delta?.content === "string")
          raw = bounded(raw + choice.delta.content);
        if (choice?.finish_reason) reason = choice.finish_reason;
        if (d.usage) {
          input = tokenCount(d.usage.prompt_tokens);
          output = tokenCount(d.usage.completion_tokens);
        }
      }
      if (!ended || reason !== "stop" || !raw) throw incomplete();
      return { raw, tokens: { input, output } };
    },
  };
}
