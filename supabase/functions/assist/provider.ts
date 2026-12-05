import Anthropic from "npm:@anthropic-ai/sdk@0.131.0";
import OpenAI from "npm:openai@6.16.0";
import { grokMessage, grokRequest, type GrokResponse, type ModelRequest } from "./grokProtocol.ts";

export const provider = Deno.env.get("LUNA_PROVIDER") || "claude";
export const keyForProvider = (selected: string) => selected === "claude" ? Deno.env.get("ANTHROPIC_API_KEY") : selected === "grok" ? Deno.env.get("XAI_API_KEY") : undefined;
export const providerKey = keyForProvider(provider);
export const modelSetting = (name: string, selected = provider) => selected === "grok" && name === "ASSIST_COLLEAGUE_TOOLS" ? "all" : Deno.env.get(name);

const grokModel = () => Deno.env.get("LUNA_GROK_MODEL") || "grok-4.7";

/** Ask the xAI model catalogue about the exact model the live gateway would request. */
export async function checkGrokModel() {
  const requested = grokModel();
  const key = keyForProvider("grok");
  if (!key) return { ok: false, requested, why: "The chat gateway has no xAI key configured." };
  try {
    const response = await fetch("https://api.x.ai/v1/models/" + encodeURIComponent(requested), {
      headers: { Authorization: "Bearer " + key }, redirect: "error", signal: AbortSignal.timeout(15000),
    });
    if (!response.ok) return { ok: false, requested, why: "xAI model lookup returned HTTP " + response.status + "." };
    const model = await response.json();
    if (typeof model?.id !== "string" || !model.id.trim()) return { ok: false, requested, why: "xAI returned no model ID." };
    return { ok: true, requested, model: model.id };
  } catch {
    return { ok: false, requested, why: "The xAI model catalogue could not be read. Try again later." };
  }
}

export function modelClient(apiKey: string, maxRetries?: number, selected = provider) {
  if (selected === "claude") return new Anthropic({ apiKey, maxRetries });
  if (selected !== "grok") throw new Error("Unknown LUNA provider");
  const api = new OpenAI({ apiKey, baseURL: "https://api.x.ai/v1", maxRetries: 0, timeout: 110000 });
  type Params = Parameters<Anthropic["beta"]["messages"]["create"]>[0];
  const named = (request: Params) => /^grok[-.]/i.test(request.model) ? request.model : grokModel();
  const params = (request: Params) => grokRequest(request as unknown as ModelRequest, named(request)) as unknown as OpenAI.Responses.ResponseCreateParamsNonStreaming;
  return { beta: { messages: {
    async create(request: Params) {
      const response = await api.responses.create(params(request));
      return grokMessage(response as unknown as GrokResponse);
    },
    stream(request: Params) {
      let onText: ((delta: string) => void) | undefined;
      let onEvent: ((event: unknown) => void) | undefined;
      return {
        on(event: string, fn: ((delta: string) => void) | ((event: unknown) => void)) {
          if (event === "text") onText = fn;
          if (event === "streamEvent") onEvent = fn as (event: unknown) => void;
        },
        async finalMessage() {
          const events = await api.responses.create({ ...params(request), stream: true });
          for await (const event of events) {
            if (event.type === "response.output_text.delta") onText?.(event.delta);
            if (event.type === "response.content_part.added" && event.part.type === "output_text") onEvent?.({ type: "content_block_start", content_block: { type: "text" } });
            if (event.type === "response.completed" || event.type === "response.incomplete") return grokMessage(event.response as unknown as GrokResponse);
            if (event.type === "error" || event.type === "response.failed") throw new Error("Grok could not finish the response");
          }
          throw new Error("Grok disconnected before the response finished");
        },
      };
    },
  } } };
}
export type ModelClient = ReturnType<typeof modelClient>;
