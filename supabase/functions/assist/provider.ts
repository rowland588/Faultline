import Anthropic from "npm:@anthropic-ai/sdk@0.131.0";
import OpenAI from "npm:openai@6.16.0";
import { grokMessage, grokRequest, type GrokResponse, type ModelRequest } from "./grokProtocol.ts";
import { openaiMessage, openaiRequest, type OpenAIModelRequest, type OpenAIResponse } from "./openaiProtocol.ts";
import {
  CHATGPT_KEY_MISSING, DEFAULT_PROVIDER, openaiHealthUrl, openaiModel, openAIHealth, parseProvider, providerCacheDecision,
  providerStatusBody, selectProvider, type LunaProvider,
} from "./lunaProvider.ts";

export { CHATGPT_KEY_MISSING };

export const provider = parseProvider(Deno.env.get("LUNA_PROVIDER")) ?? DEFAULT_PROVIDER;
export const keyForProvider = (selected: string) => selected === "claude" ? Deno.env.get("ANTHROPIC_API_KEY") : selected === "grok" ? Deno.env.get("XAI_API_KEY") : selected === "openai" ? Deno.env.get("OPENAI_API_KEY") : undefined;
export const providerKey = keyForProvider(provider);
export const modelSetting = (name: string, selected = provider) => (selected === "grok" || selected === "openai") && name === "ASSIST_COLLEAGUE_TOOLS" ? "all" : Deno.env.get(name);

const grokModel = () => Deno.env.get("LUNA_GROK_MODEL") || "grok-4.7";
const envGet = (name: string) => Deno.env.get(name) ?? undefined;

type ProviderDb = {
  from: (table: string) => {
    select: (cols: string) => { eq: (col: string, id: number) => { maybeSingle: () => Promise<{ data: { provider?: string } | null; error: { message?: string } | null }> } };
    upsert: (row: { id: number; provider: string; updated_at: string }) => Promise<{ error: { message?: string } | null }>;
  };
};

let providerCache: { at: number; absent: boolean; saved: string | null } | null = null;

/** The saved row, or null when the table is not there or empty. A missing table is not asked again for ten minutes. */
export async function readSavedProvider(admin: ProviderDb, force = false): Promise<string | null> {
  const now = Date.now();
  if (providerCache && providerCacheDecision(providerCache, now, force) === "use") return providerCache.saved;
  const { data, error } = await admin.from("luna_provider").select("provider").eq("id", 1).maybeSingle();
  if (error) {
    providerCache = { at: now, absent: true, saved: null };
    return null;
  }
  const saved = typeof data?.provider === "string" ? data.provider : null;
  providerCache = { at: now, absent: false, saved };
  return saved;
}

export async function liveProvider(admin: ProviderDb): Promise<LunaProvider> {
  return selectProvider(Deno.env.get("LUNA_PROVIDER") ?? undefined, await readSavedProvider(admin)).provider;
}

export async function writeSavedProvider(admin: ProviderDb, next: LunaProvider): Promise<{ ok: true; provider: LunaProvider } | { ok: false; why: string }> {
  providerCache = null;
  const { error } = await admin.from("luna_provider").upsert({ id: 1, provider: next, updated_at: new Date().toISOString() });
  if (error) return { ok: false, why: "The provider setting is not on the database yet. Set LUNA_PROVIDER in Supabase secrets until that table is applied. Chat stays as it is." };
  providerCache = { at: Date.now(), absent: false, saved: next };
  return { ok: true, provider: next };
}

export async function providerStatus(admin: ProviderDb) {
  const saved = await readSavedProvider(admin, true);
  const chosen = selectProvider(Deno.env.get("LUNA_PROVIDER") ?? undefined, saved);
  return providerStatusBody(chosen, !!Deno.env.get("OPENAI_API_KEY"));
}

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

/** A tiny catalogue read. It does not switch the provider and it does not spend a completion. */
export async function checkOpenAI() {
  const requested = openaiModel("work", envGet);
  const key = keyForProvider("openai");
  if (!key) return { ok: false, requested, why: CHATGPT_KEY_MISSING };
  try {
    const response = await fetch(openaiHealthUrl(requested), {
      headers: { Authorization: "Bearer " + key }, redirect: "error", signal: AbortSignal.timeout(15000),
    });
    let body: unknown = null;
    try { body = await response.json(); } catch { /* a non-JSON error still reports the status */ }
    return openAIHealth(response.status, body, requested);
  } catch {
    return { ok: false, requested, why: "ChatGPT could not be reached. Try again later." };
  }
}

export function modelClient(apiKey: string, maxRetries?: number, selected = provider) {
  type Params = Parameters<Anthropic["beta"]["messages"]["create"]>[0];
  if (selected === "claude") {
    const api = new Anthropic({ apiKey, maxRetries });
    const fix = (request: Params): Params => request.model && /^claude-/i.test(request.model) ? request : { ...request, model: "claude-sonnet-5-5" };
    return { beta: { messages: {
      create: (request: Params) => api.beta.messages.create(fix(request)),
      stream: (request: Params) => api.beta.messages.stream(fix(request)),
    } } };
  }
  if (selected === "openai") {
    const api = new OpenAI({ apiKey, baseURL: "https://api.openai.com/v1", maxRetries: 0, timeout: 110000 });
    const named = (request: Params) => /^(gpt-|o\d)/i.test(request.model) ? request.model : openaiModel("work", envGet);
    const params = (request: Params) => openaiRequest(request as unknown as OpenAIModelRequest, named(request));
    return { beta: { messages: {
      async create(request: Params) {
        const response = await api.responses.create(params(request) as unknown as OpenAI.Responses.ResponseCreateParamsNonStreaming);
        return openaiMessage(response as unknown as OpenAIResponse);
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
            const events = await api.responses.create({ ...params(request), stream: true } as unknown as OpenAI.Responses.ResponseCreateParamsStreaming);
            for await (const event of events) {
              if (event.type === "response.output_text.delta") onText?.(event.delta);
              if (event.type === "response.content_part.added" && event.part.type === "output_text") onEvent?.({ type: "content_block_start", content_block: { type: "text" } });
              if (event.type === "response.completed" || event.type === "response.incomplete") return openaiMessage(event.response as unknown as OpenAIResponse);
              if (event.type === "error" || event.type === "response.failed") throw new Error("ChatGPT could not finish the response");
            }
            throw new Error("ChatGPT disconnected before the response finished");
          },
        };
      },
    } } };
  }
  if (selected !== "grok") throw new Error("Unknown LUNA provider");
  const api = new OpenAI({ apiKey, baseURL: "https://api.x.ai/v1", maxRetries: 0, timeout: 110000 });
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
