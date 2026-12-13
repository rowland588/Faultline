// COPIED FROM src/lib by scripts/sync-assist.mjs — edit the source, then run it.
/* Luna's chat provider. One setting: grok, claude or openai. The live default is OpenAI.
 * A figure is never worked here. This only chooses who speaks. */

export const CHATGPT_KEY_MISSING = "ChatGPT key isn't set yet";

export type LunaProvider = 'grok' | 'claude' | 'openai';
export const DEFAULT_PROVIDER: LunaProvider = 'openai';
export const PROVIDERS: readonly LunaProvider[] = ['grok', 'claude', 'openai'];

export const PROVIDER_LABEL: Record<LunaProvider, string> = {
  grok: 'Grok',
  claude: 'Claude',
  openai: 'ChatGPT',
};

/** Current OpenAI model ids (developers.openai.com, 9 December 2026). Change these without touching the adapter. */
export const OPENAI_MODELS = {
  /** Everyday colleague, talk, story and structured reads. Accepts images. */
  work: 'gpt-6.2-sol',
  /** Cheaper social turns and simple reads. Accepts images. */
  fast: 'gpt-6-luna',
  /** Photo-to-document and walk photos. The work model, unless LUNA_OPENAI_VISION_MODEL names another gpt id. */
  vision: 'gpt-6.2-sol',
} as const;

export type OpenAIRole = keyof typeof OPENAI_MODELS;

const GPT_ID = /^(gpt-|o\d)/i;

export function parseProvider(value: unknown): LunaProvider | null {
  if (typeof value !== 'string') return null;
  const v = value.trim().toLowerCase();
  if (v === 'grok' || v === 'claude' || v === 'openai') return v;
  return null;
}

/** Saved row wins, then the env, then OpenAI. An unknown word is not a provider. */
export function selectProvider(env: string | undefined, saved: string | null | undefined): { provider: LunaProvider; source: 'saved' | 'env' | 'default' } {
  const fromSaved = parseProvider(saved ?? undefined);
  if (fromSaved) return { provider: fromSaved, source: 'saved' };
  const fromEnv = parseProvider(env);
  if (fromEnv) return { provider: fromEnv, source: 'env' };
  return { provider: DEFAULT_PROVIDER, source: 'default' };
}

/** Optional per-task override. `talk=openai,story=claude`. A task not named keeps the base provider. A bad value is ignored. */
export function providerForTask(task: string, base: LunaProvider, raw: string | undefined): LunaProvider {
  // A legacy task override must never downgrade the owner's OpenAI selection.
  if (base === 'openai' || !raw?.trim()) return base;
  const want = task.trim().toLowerCase();
  for (const part of raw.split(',')) {
    const eq = part.indexOf('=');
    if (eq < 0) continue;
    const name = part.slice(0, eq).trim().toLowerCase();
    const parsed = parseProvider(part.slice(eq + 1));
    if (name === want && parsed) return parsed;
  }
  return base;
}

export function openaiModel(role: OpenAIRole, get?: (name: string) => string | undefined): string {
  const envName = role === 'fast' ? 'LUNA_OPENAI_FAST_MODEL' : role === 'vision' ? 'LUNA_OPENAI_VISION_MODEL' : 'LUNA_OPENAI_MODEL';
  const set = get?.(envName)?.trim();
  if (set && GPT_ID.test(set)) return set;
  if (role === 'vision') {
    const work = openaiModel('work', get);
    return work;
  }
  return OPENAI_MODELS[role];
}

/** What the owner is told. Never includes a key. */
export function providerStatusBody(chosen: { provider: LunaProvider; source: 'saved' | 'env' | 'default' }, openaiKeySet: boolean) {
  return {
    ok: true as const,
    provider: chosen.provider,
    source: chosen.source,
    label: PROVIDER_LABEL[chosen.provider],
    openaiKey: openaiKeySet,
    models: { work: OPENAI_MODELS.work, fast: OPENAI_MODELS.fast, vision: OPENAI_MODELS.vision },
  };
}

export function switchConfirm(next: LunaProvider): string {
  return `Switch Luna's chat to ${PROVIDER_LABEL[next]}? She uses it for words only. Figures stay the app's. Nothing changes until you confirm.`;
}

export const OPENAI_API = 'https://api.openai.com/v1';
export const OPENAI_RESPONSES_URL = `${OPENAI_API}/responses`;
export const openaiHealthUrl = (model: string) => `${OPENAI_API}/models/${encodeURIComponent(model)}`;

export function openAIHealth(status: number, body: unknown, requested: string): { ok: true; requested: string; model: string } | { ok: false; requested: string; why: string } {
  if (status === 401 || status === 403) return { ok: false, requested, why: 'ChatGPT refused the key.' };
  if (status < 200 || status >= 300) return { ok: false, requested, why: `ChatGPT model lookup returned HTTP ${status}.` };
  const id = body && typeof body === 'object' && 'id' in body && typeof (body as { id: unknown }).id === 'string' ? (body as { id: string }).id.trim() : '';
  if (!id) return { ok: false, requested, why: 'ChatGPT returned no model ID.' };
  return { ok: true, requested, model: id };
}

/** Absent table: skip the lookup for ten minutes. A table that answered is read again every time, so a switch is seen on the next ask. */
export function providerCacheDecision(state: { at: number; absent: boolean } | null, now: number, force: boolean): 'use' | 'read' {
  if (force || !state || !state.absent) return 'read';
  return now - state.at < 600_000 ? 'use' : 'read';
}

/** Strong model for a provider. Grok stays the one configured model. Claude stays Sonnet. OpenAI stays the work id. */
export function strongModel(selected: LunaProvider, get: (name: string) => string | undefined): string {
  if (selected === 'grok') return get('LUNA_GROK_MODEL')?.trim() || 'grok-4.7';
  if (selected === 'openai') return openaiModel('work', get);
  return 'claude-sonnet-5-5';
}

export function fastModel(selected: LunaProvider, get: (name: string) => string | undefined): string {
  if (selected === 'grok') return get('LUNA_GROK_MODEL')?.trim() || 'grok-4.7';
  if (selected === 'openai') return openaiModel('fast', get);
  return 'claude-haiku-5-5';
}
