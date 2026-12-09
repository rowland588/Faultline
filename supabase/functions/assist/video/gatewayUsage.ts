// COPIED FROM src/tools/video by scripts/sync-assist.mjs — edit the source, then run it.
/* WHAT NAMING THE WORK COSTS, AND A PERSON'S DAY — the one cost control on
 * the camera's AI (docs/VIDEO.md; docs/DIRECTION.md: the only AI is the voice
 * and the camera). The gateway (supabase/functions/assist, task `video-label`)
 * prices every answer by its model and holds a person to an allowance a day,
 * by number and by cost, kept in assist_usage (supabase/ASSIST_USAGE.sql).
 * Copied into the gateway by scripts/sync-assist.mjs; this is the source. */

/** Short-context $ per million tokens for a published Grok text model: input, cached input, output.
 *  At 200k prompt tokens and above the whole request is billed at double (docs.grok.com pricing, 5 December 2026). */
const GROK_SHORT: Record<string, [number, number, number]> = {
  'grok-4.7': [2, 0.5, 6],
  'grok-4.6': [2, 0.5, 6],
  'grok-4.5': [2, 0.3, 6],
  'grok-4.3': [1.25, 0.2, 2.5],
  'grok-4.20': [1.25, 0.2, 2.5],
};

function grokShort(model: string): [number, number, number] | undefined {
  if (/^grok-4\.20(?:$|-)/.test(model)) return GROK_SHORT['grok-4.20'];
  const family = /^(grok-4\.(?:7|6|5|3))(?:$|-)/.exec(model);
  return family ? GROK_SHORT[family[1]] : undefined;
}

/** Short-context and long-context $ per million tokens: input, cached input, output.
 *  Long context starts at 272k input tokens (developers.openai.com pricing, 9 December 2026).
 *  An unknown gpt id is priced as gpt-6-astra, the dearest flagship, so a budget cannot run over by a miss. */
const OPENAI_RATES: Record<string, { short: [number, number, number]; long: [number, number, number] }> = {
  'gpt-6.2-astra': { short: [8, 0.4, 40], long: [16, 0.8, 60] },
  'gpt-6.2-sol': { short: [2, 0.1, 10], long: [4, 0.2, 15] },
  'gpt-6.1-sol': { short: [2, 0.1, 10], long: [4, 0.2, 15] },
  'gpt-6.1-terra': { short: [1, 0.05, 5], long: [2, 0.1, 7.5] },
  'gpt-6-luna': { short: [0.1, 0.01, 0.5], long: [0.2, 0.02, 0.75] },
  'gpt-6-sol': { short: [2, 0.2, 10], long: [4, 0.4, 15] },
  'gpt-6-astra': { short: [10, 1, 50], long: [20, 2, 75] },
};

function openaiRates(model: string): { short: [number, number, number]; long: [number, number, number] } | undefined {
  const id = model.toLowerCase();
  if (OPENAI_RATES[id]) return OPENAI_RATES[id];
  const known = Object.keys(OPENAI_RATES).find(k => id.startsWith(k + '-'));
  if (known) return OPENAI_RATES[known];
  if (id.startsWith('gpt-') || id.startsWith('chatgpt-') || /^o\d/.test(id)) return OPENAI_RATES['gpt-6-astra'];
  return undefined;
}

function modelFamily(model: string | null): string | undefined {
  const id = model ?? '';
  if (/^claude(?:[.-]|$)/i.test(id)) return 'claude';
  if (/^grok(?:[.-]|$)/i.test(id)) return 'grok';
  if (/^(?:gpt-|chatgpt-|o\d)/i.test(id)) return 'openai';
  return undefined;
}

/** $ per million tokens, input and output (the claude-api reference, 6 October 2026). */
export const PRICES: Record<string, [number, number]> = {
  'claude-opus-5-5': [4, 20],
  'claude-sonnet-5-5': [2, 10],
  'claude-haiku-5-5': [0.1, 0.5],
  'claude-fable-5-1': [10, 50],
};

export interface Usage {
  provider_cost_micros?: number;
  server_tool_use?: { web_search_requests?: number | null } | null;
  input_tokens?: number;
  output_tokens?: number;
  cache_read_input_tokens?: number | null;
  cache_creation_input_tokens?: number | null;
  /** The cache writes by how long they are kept — a 1-hour write costs twice the input price, a 5-minute one a quarter more. */
  cache_creation?: { ephemeral_5m_input_tokens?: number | null; ephemeral_1h_input_tokens?: number | null } | null;
}

/** A cache read as a share of the input price: a twentieth on Opus 5.5 and Sonnet 5.5 ($0.20 and $0.10 a million — the claude-api
 *  reference, 3 November 2026), a tenth elsewhere. It was a tenth for every model until 12 November, which overstated what Luna cost. */
export const CACHE_READ: Record<string, number> = { 'claude-opus-5-5': 0.05, 'claude-sonnet-5-5': 0.05 };
/** The parts of an answer's input, apart: fresh, read from the cache, written for five minutes, written for an hour. */
export function usageParts(u: Usage): { fresh: number; read: number; write5m: number; write1h: number; out: number } {
  const written = u.cache_creation_input_tokens ?? 0;
  const h = u.cache_creation?.ephemeral_1h_input_tokens ?? 0;
  const m = u.cache_creation ? (u.cache_creation.ephemeral_5m_input_tokens ?? Math.max(0, written - h)) : written;
  return { fresh: u.input_tokens ?? 0, read: u.cache_read_input_tokens ?? 0, write5m: m, write1h: h, out: u.output_tokens ?? 0 };
}

/** What one answer cost, in millionths of a dollar — cache reads at the model's own share (CACHE_READ), cache writes at a
 *  quarter more for five minutes and double for an hour, as the API bills them. An unknown model is priced as the dearest,
 *  so a budget never runs over by a mistake. */
export function costMicros(model: string, u: Usage): number {
  if (u.provider_cost_micros != null && Number.isFinite(u.provider_cost_micros) && u.provider_cost_micros >= 0) return Math.ceil(u.provider_cost_micros);
  const grok = grokShort(model);
  if (grok) {
    const p = usageParts(u);
    const tier = p.fresh + p.read >= 200_000 ? 2 : 1;
    const [inP, cacheP, outP] = grok;
    return Math.ceil(tier * (inP * p.fresh + cacheP * p.read + outP * p.out)) + Math.max(0, u.server_tool_use?.web_search_requests ?? 0) * 5_000;
  }
  const openai = openaiRates(model);
  if (openai) {
    const p = usageParts(u);
    const [inP, cacheP, outP] = p.fresh + p.read >= 272_000 ? openai.long : openai.short;
    const writes = p.write5m * inP * 1.25 + p.write1h * inP * 2;
    return Math.ceil(inP * p.fresh + cacheP * p.read + writes + outP * p.out) + Math.max(0, u.server_tool_use?.web_search_requests ?? 0) * 10_000;
  }
  const [inP, outP] = PRICES[model] ?? [10, 50];
  const p = usageParts(u);
  const dollars = (p.fresh * inP + p.read * inP * (CACHE_READ[model] ?? 0.1) + p.write5m * inP * 1.25 + p.write1h * inP * 2 + p.out * outP) / 1_000_000;
  return Math.round(dollars * 1_000_000) + Math.max(0, u.server_tool_use?.web_search_requests ?? 0) * 10_000;
}

export interface Allowance { calls: number; micros: number }

export function lunaDailyAllowance(get: (name: string) => string | undefined): Allowance {
  return {
    calls: Number(get('ASSIST_COLLEAGUE_DAILY_CALLS') ?? 120) || 120,
    micros: Math.round((Number(get('ASSIST_COLLEAGUE_DAILY_USD') ?? 8) || 8) * 1_000_000),
  };
}

/** What a refusal says — by number, and by cost (in dollars, two places). */
export interface AllowanceWords { calls: (n: number) => string; spent: (usd: string) => string }

const NAMING: AllowanceWords = {
  calls: n => `That is ${n} readings named in a day — the allowance comes back over the next 24 hours. Name the work as you review meanwhile.`,
  spent: usd => `Today's allowance for naming the work is spent ($${usd}). Name it as you review meanwhile.`,
};

/** May this person ask again today? Counted over the last 24 hours of their
 *  own answers, by number and by cost — each task its own allowance, said in
 *  its own words (Line Talk's answers: lib/talkAssist TALK_ALLOWANCE). */
export function allowance<T extends {at: string | number; cost_micros: number | null}>(rows: readonly T[], now: number, limit: Allowance, say: AllowanceWords = NAMING, countsAsCall?: (row: T) => boolean): { ok: boolean; why?: string; used: Allowance } {
  const since = now - 86_400_000;
  const mine = rows.filter(r => (typeof r.at === 'number' ? r.at : Date.parse(r.at)) > since);
  const used = { calls: countsAsCall ? mine.filter(countsAsCall).length : mine.length, micros: mine.reduce((n, r) => n + (r.cost_micros ?? 0), 0) };
  if (used.calls >= limit.calls) return { ok: false, why: say.calls(limit.calls), used };
  if (used.micros >= limit.micros) return { ok: false, why: say.spent((limit.micros / 1e6).toFixed(2)), used };
  return { ok: true, used };
}

/** Exam calls are limited per provider. Spend includes ALL exam providers. Legacy unidentified models count for either. */
export function examAllowance(rows: readonly {at: string | number; cost_micros: number | null; model: string | null}[], now: number, limit: Allowance, provider: string) {
  const words = {
    calls: (n: number) => `The ${provider} exam has used its ${n} responses in the last 24 hours.`,
    spent: (usd: string) => `The exams have reached their shared $${usd} allowance for the last 24 hours.`,
  };
  return allowance(rows, now, limit, words, row => {
    const family = modelFamily(row.model);
    return !family || family === provider;
  });
}
