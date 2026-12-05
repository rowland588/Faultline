/* CLIENT-OFFICE PRESENTATION (27 November — Rowland: walk in, say hello, then ask about their data).
 *
 * When they ask about figures and have not named graphs, a table or a report, the app starts the look-up and asks once how they
 * would like it — chips, same idea as conversational documents (SOP vs work instruction). If they already named the form, it just
 * does that. Every figure is the app's. Pure. */

import { chartNow, type Chart, type DataResult } from '../lib/data/outputs';
import type { ColleagueTurn, Used } from './conversation';

export type PresentForm = 'graphs' | 'table' | 'report';

export const PRESENT_ASK = "Which would you like: graphs, a table, a written report, or all formats?";
export const PRESENT_CHIPS = ['Graphs', 'A table', 'A report', 'All formats'] as const;

const command = (s: string) => s.trim()
  .replace(/^(?:(?:hey\s+)?luna[, ]+)?(?:please[, ]+)?(?:(?:can|could|would) you\s+)?(?:please\s+)?/i, '')
  .replace(/[.!?]+$/, '')
  .trim();

/** The presentation they named — graphs, a table, a report — or undefined when the form is still open. */
export function presentForm(said: string): PresentForm | undefined {
  const s = command(said).replace(/\s+/g, ' ');
  if (!s) return undefined;
  if (/^graphs?$/i.test(s) || /^(?:as|in|on)\s+(?:a\s+|the\s+)?graphs?$/i.test(s) || /^show that as a graph$/i.test(s)) return 'graphs';
  if (/^a table$/i.test(s) || /^(?:as|in|on)\s+(?:a\s+|the\s+)?tables?$/i.test(s)) return 'table';
  if (/^a report$/i.test(s) || /^(?:as|in|into)\s+(?:a\s+|the\s+)?reports?$/i.test(s) || /^put that in(?:to)? a report$/i.test(s)) return 'report';
  if (/\b(?:as|in|into|on)\s+(?:an?\s+|the\s+)?(?:graphs?|charts?|plots?|pictures?|visuals?)\b/i.test(s)) return 'graphs';
  if (/\b(?:graphs?|charts?|plots?)\b/i.test(s) && !/\bno (?:graphs?|charts?|plots?)\b/i.test(s)) return 'graphs';
  if (/\b(?:as|in|into)\s+(?:an?\s+|the\s+)?tables?\b|\ba table\b/i.test(s)) return 'table';
  if (/\b(?:as|in|into)\s+(?:an?\s+|the\s+)?reports?\b/i.test(s)) return 'report';
  return undefined;
}

/** A look at their figures — top losses, last week vs the week before — not a greeting and not a document. */
export function dataAsk(said: string): boolean {
  const s = command(said);
  if (!s) return false;
  return /\b(?:top\s+\w+|loss(?:es)?|last\s+week|this\s+week|week\s+before|compared(?:\s+to|\s+with)?|versus|vs\.?|what\s+happened)\b/i.test(s);
}

/** Discover first when the user has not already named a measure. */
export function asksWhichLoss(said: string) {
  const question = command(said);
  const subject = question.replace(/\b(?:over|at the same) time\b/gi, '');
  return /\bloss(?:es)?\b/i.test(question)
    && /\b(?:what|which|show|find|rank|see|top|main|biggest|largest|investigate|chart|graph)\b/i.test(question)
    && !/\b(?:downtime|dt|time|output|units?|packs?|yield|weight|oee|availability|performance|quality|scrap|waste|costs?|money|gbp|eur|usd|pounds?|dollars?|minutes?|hours?|kilograms?|tonnes?)\b|[£$€]/i.test(subject);
}

export function recordedLossChoices(steps: readonly Used[], results: readonly DataResult[]) {
  const ids = new Set(steps.filter(s => s.status === 'done' && (s.name === 'query_data' || s.name === 'query_workbook'))
    .flatMap(s => s.refs.filter(r => r.kind === 'result').map(r => r.id)));
  const measured = results.filter(r => ids.has(r.id) && r.result.rowsMatched > 0 &&
    r.result.groups.some(g => g.values.some(v => typeof v === 'number' && v !== 0)));
  return measured.flatMap(r => {
    const groups = r.result.groups.filter(g => g.values.some(v => typeof v === 'number' && v !== 0));
    const labels = measured.length === 1 && r.result.groupBy.length === 1
      ? [...new Set(groups.map(g => g.key.join(' ').trim()).filter(Boolean))].slice(0, 3) : [];
    return (labels.length ? labels : [r.title]).map(label => ({
      resultId: r.id,
      label: measured.length > 1 ? r.title + ' · ' + r.source.name : label,
      prompt: 'Investigate the loss in ' + r.title + (labels.length ? ' for ' + label : '') + ' using saved result ' + r.id + '.',
    }));
  });
}

export function presentWholePack(said: string): boolean {
  const words = command(said).toLowerCase().replace(/,? please$/, '').trim();
  return /^(?:present (?:all|everything|the (?:whole )?(?:pack|presentation))|show (?:me |us )?(?:the whole pack|(?:it all|all of it|everything) (?:as|in) (?:a |one )?(?:structured |board )?presentation))$/.test(words);
}

/** Form still open: start the work and ask how they would like it. Named form: do that, do not ask again. */
export function presentOffer(said: string): boolean {
  return !asksWhichLoss(said) && dataAsk(said) && !presentForm(said);
}

const DREW = new Set(['make_chart', 'refine_chart', 'build_report']);

/** A result of this turn with two or more plotted groups — enough for graphs or a table, including week vs week. */
export function presentWorth(steps: readonly Used[], results: ReadonlyMap<string, DataResult>): boolean {
  const done = steps.filter(s => s.status === 'done');
  if (done.some(s => DREW.has(s.name))) return false;
  return done.flatMap(s => s.refs.filter(r => r.kind === 'result').map(r => results.get(r.id)))
    .some(r => !!r && r.result.groups.filter(g => typeof g.values[0] === 'number').length >= 2);
}

/** The organic lead, then her words — never a figure of its own. */
export function presentLead(reply: string, offering: boolean): string {
  if (!offering) return reply;
  if (reply.includes(PRESENT_ASK)) return reply;
  const body = reply.trim();
  if (!body || body === 'Done.') return PRESENT_ASK;
  return `${body}\n\n${PRESENT_ASK}`;
}

export function presentOffered(suggestions: readonly string[] | undefined): boolean {
  return !!suggestions?.some(s => s === PRESENT_CHIPS[0] || s === 'Show that as a graph');
}

/** Keep an offered format tied to the reply whose figures the person selected. */
export function offeredResults(reply?: ColleagueTurn, history: readonly ColleagueTurn[] = [], explicitReport = false): string[] | undefined {
  if (!reply) return undefined;
  const offered = presentOffered(reply.suggestions);
  if (!offered && !explicitReport) return undefined;
  if (reply.presentationResultIds) return reply.presentationResultIds;
  // Older clarification turns predate saved result references. Follow only consecutive clarification replies.
  if (reply.byCode && reply.text === PRESENT_ASK) {
    const index = history.findIndex(t => t.id === reply.id);
    for (let i = index - 1; i >= 0; i--) {
      const earlier = history[i];
      if (earlier.struck || earlier.kind !== 'reply') continue;
      if (earlier.byCode && earlier.text === PRESENT_ASK && !earlier.presentationResultIds) continue;
      return offeredResults(earlier) ?? [];
    }
  }
  const ids = [...new Set((reply.used ?? []).filter(step => step.status === 'done')
    .flatMap(step => step.refs.filter(ref => ref.kind === 'result').map(ref => ref.id)))];
  return ids.length || offered ? ids : undefined;
}

export function presentationOutputs<T extends {results: DataResult[]; charts: Chart[]}>(outputs: T, ids?: readonly string[]): T {
  if (!ids) return outputs;
  const selected = new Set(ids);
  return {...outputs, results: outputs.results.filter(r => selected.has(r.id)),
    charts: outputs.charts.filter(c => c.versions.length && selected.has(chartNow(c).resultId))};
}

export function formatSelection(text: string): typeof PRESENT_CHIPS[number] | undefined {
  const answer = command(text).toLowerCase().replace(/,? (?:please|thanks)$/, '').trim();
  if (/^(?:(?:show|give) (?:me|us) )?(?:(?:as |in )?(?:the |a ))?(?:graphs?|charts?)$/i.test(answer)) return 'Graphs';
  if (/^(?:(?:show|give) (?:me|us) )?(?:(?:as |in )?(?:the |a ))?table$/i.test(answer)) return 'A table';
  if (/^(?:(?:show|give) (?:me|us) )?(?:(?:as |in )?(?:the |a ))?(?:written )?report$/i.test(answer)) return 'A report';
  if (/^(?:all formats|all of (?:them|it))$/i.test(answer)) return 'All formats';
}

/** Resolve direct requests to present existing visuals locally. Tailored analysis stays with the model. */
export function briefingRequest(words: string) {
  return /^(?:luna[, ]+)?(?:please )?(?:present|brief (?:us|me) on) (?:this|that|these|those)(?: (?:charts|graphs|results|figures))?(?: (?:to|for) (?:the |our )?(?:shift leaders|team|board|customer))?[.!?]*$/i.test(words.trim());
}
