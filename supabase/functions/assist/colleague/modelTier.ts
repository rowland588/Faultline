// COPIED FROM src/tools/colleague by scripts/sync-assist.mjs — edit the source, then run it.
/* Luna model tier — rules only, no extra AI call (27 November, docs/AI-COST.md §4.3).
 *
 * Tiers:
 *   social — greetings/chit-chat (colleagueFastChat / colleague/hello); no gateway tools.
 *   read   — simple read-only status/list lookups; Sonnet (`ASSIST_COLLEAGUE_READ_MODEL`).
 *   opus   — investigation, diagnosis, reports, writes, jobs, analysis, multi-round; Opus (`ASSIST_COLLEAGUE_MODEL`).
 *
 * When unsure → opus. Figures are still worked only by the app; this only picks the model. */

import type { ColleagueAsk } from './colleagueAssist.ts';

export type LunaModelTier = 'social' | 'read' | 'opus';

/** An open job in the conversation threads (colleague/job focusText) — always the capable model. */
const JOB_IN_FOCUS = /\bJOB IN HAND\b/i;

/** Investigation, writes, reports, analysis, jobs — never the read tier. */
const OPUS_SIGNAL = new RegExp(
  [
    String.raw`\b(xlsx|sheets?|datasets?|uploaded|files?|attachments?|linked data|connected data|contacts?|trial results?)\b`,
    String.raw`\b(why|root cause|diagnos|investigat|analys|analyz|compare|trend|recover|missed target|shortfall|lost time|night shift)`,
    String.raw`\bwhere(?:'s| is| does)? the loss`,
    String.raw`\b(report|pack|slides?|pptx|pdf|briefing|handover|dashboard)`,
    String.raw`\b(make|build|create|raise|start|attach|fill|update|change|set|confirm|archive|remind me|send( this)?|email)`,
    String.raw`\b(find out|sort this|get me ready|go through|put it in|prepare me|look at .+ and tell)`,
    String.raw`\b(educate yourself|process of making|how (they|it) make|how .{0,40}made|learn (the |this |that )?(business|company))`,
    String.raw`\b(plan_job|job_step|workbook|excel|spreadsheet|query_data|work_out|run_analysis|run_calculator)`,
    String.raw`\b(share of|percentage|per line|per shift|by month|by week|top\s+\d|rank|derive|having)`,
    String.raw`\b(chart|graph|draw|visuali[sz])`,
    String.raw`\b(cost|£|\bpound|money|labour|labor|margin|contribution)`,
    String.raw`\b(project|dmaic|pdca|6m|fishbone|countermeasure|smed|changeover)`,
    String.raw`\b(photo|picture|image|manual|document|specification|sop)`,
    String.raw`\b(which line lost|across the|every line|all lines|worst|best line)`,
  ].join('|'),
  'i',
);

/** Simple read-only asks — status, lists, who owes — one pass over existing records. */
const READ_SIGNAL = new RegExp(
  [
    String.raw`^(?:which|what) (?:actions|problems) are (?:still )?(?:open|overdue)(?: on (?:line|unit|cell) [a-z0-9-]+)?[?.!]*$`,
    String.raw`^(what(\s+is|\s*'s)\s+open|what problems|list (the )?(open )?problems|how many (open )?problems)`,
    String.raw`^(who (has|owes)|overdue|what('s| is) (late|overdue))`,
    String.raw`^(what('s| is) the (state|status)|status of|how is line\b|how('s| is) line\b)`,
    String.raw`^(show me |tell me )?(the )?(open )?problems\b`,
    String.raw`^(list|show) (the )?(open )?(actions|programs)\b`,
    String.raw`^(what programs|what('s| is) running on)\b`,
    String.raw`^what (do we have|is there) open\b`,
    String.raw`^(any|are there) (open )?problems\b`,
  ].join('|'),
  'i',
);

const norm = (s: string) => s.trim().replace(/\s+/g, ' ');

/** Work-path tier only — call after colleagueFastChat; social is handled in colleagueRequest. */
export function lunaWorkModelTier(ask: ColleagueAsk): 'read' | 'opus' {
  if (ask.pending) return 'opus';
  if (ask.images.length) return 'opus';
  const focus = ask.focus?.trim() ?? '';
  if (JOB_IN_FOCUS.test(focus)) return 'opus';
  const last = ask.turns[ask.turns.length - 1];
  if (!last || last.role !== 'person' || last.photo) return 'opus';
  const text = norm(last.text);
  if (!text || text.length > 200) return 'opus';
  if (OPUS_SIGNAL.test(text)) return 'opus';
  if (!READ_SIGNAL.test(text)) return 'opus';
  /* A follow-up in a long thread without pending is still read if the latest words are simple.
     Spoken does not change this: a status question on the floor is the same read. */
  return 'read';
}

/** A turn that needs the slow think: an investigation, a write, a report, a job, a photo, or a round already under way. */
function hardThought(ask: ColleagueAsk): boolean {
  if (ask.pending || ask.images.length) return true;
  if (JOB_IN_FOCUS.test(ask.focus?.trim() ?? '')) return true;
  const last = ask.turns[ask.turns.length - 1];
  if (!last || last.role !== 'person' || last.photo) return true;
  return OPUS_SIGNAL.test(norm(last.text));
}

/** Grok effort. A simple read and ordinary talk, spoken or typed, reason low so the first words are not held behind a long think.
 *  An investigation keeps the configured effort, which is high unless a secret says otherwise. */
export function lunaGrokEffort(ask: ColleagueAsk, tier: 'read' | 'opus', configured: string): string {
  if (tier === 'read' || configured === 'low') return 'low';
  return hardThought(ask) ? configured : 'low';
}