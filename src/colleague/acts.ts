/* CONVERSATION ACTS — what a person can say to Luna that the app does itself (24 November 2026).
 *
 * Rowland: "make a report, she does; send the report, she does; let’s track that; remind me tomorrow, she does."
 * Parsed here, in code, so the well-formed phrasing never waits on a gateway round. Anything else still goes to Luna.
 *
 * Luna product only (`#/ai`). Reports and summaries are hers. Reminders stay on this device and on her page — never a
 * Faultline action, never a catalogue tool, never the G6 overnight job loop. Pure: no browser, no storage. */

import { addDays } from '../lib/weeks';
import { chartNow, findingOf, latestSaved, seriesOf, type Chart, type ConvReport, type DataResult, type ReportSection } from '../lib/data/outputs';

export type ConversationAct =
  | { kind: 'remind'; when: string; what: string }
  | { kind: 'report' }
  | { kind: 'send'; to: string };

const EMAIL = /([a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,})/;
const DAYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'] as const;
const clip = (s: string, n = 200) => s.replace(/[.!?]+$/, '').trim().slice(0, n);
const whatOf = (s?: string) => clip(s || '') || 'what we were talking about';

function nextNamedDay(today: string, name: string): string {
  const want = DAYS.indexOf(name.toLowerCase() as typeof DAYS[number]);
  const have = new Date(`${today}T12:00:00`).getDay();
  const add = ((want - have + 7) % 7) || 7;
  return addDays(today, add);
}

/** The user explicitly wants a discussion or has withheld permission for this turn. */
export function discussionOnly(text: string): boolean {
  const words = text.trim().toLowerCase().replace(/[’]/g, "'").replace(/^(?:hey )?luna[, ]+/, '');
  const clauses = words.split(/[.!?;]+|,?\s+and then\s+|,?\s+then\s+/).map(s => s.trim()).filter(Boolean);
  let discuss = false;
  for (const clause of clauses) {
    if (/^(?:please[, ]+)?(?:do not|don't|never) (?:record|save|change|create|log|send|update|write|add|delete|remove|assign|mark)\b/.test(clause)
        || /\b(?:do not|don't) (?:record|save|change|create|log|send|update|write) (?:anything|any records?|any actions?)(?: yet| for now| please)?$/.test(clause)
        || /^(?:(?:let's|let us|can we|could we|i want to|i'd like to) )?(?:just |only )?(?:discuss|talk (?:about|through)|think (?:about|through))\b/.test(clause)
        || /^(?:what (?:would|might) happen if|what if|suppose (?:we|the|a|an|it)|should we|would it (?:help|matter|make sense) if|(?:could|might) we consider)\b/.test(clause)
        || /^(?:(?:could|might) we (?:perhaps )?|do we (?:need|want) to )(?:assign|record|log|raise|add|save|change|send)\b/.test(clause)) {
      discuss = true;
    } else if (/^(?:and |now |please )*(?:(?:can|could|would) you |i (?:want|need) you to )?(?:make|create|build|record|log|add|change|raise|send|save|update|set|mark|write|start|assign)\b/.test(clause)) {
      discuss = false;
    }
  }
  return discuss;
}

/** The whole of what was said, as a conversation act — or null, so Luna answers as before. A short timer
 *  ("remind me in twenty minutes") is start_timer, not a reminder for a day. */
export function conversationAct(text: string, today: string): ConversationAct | null {
  const s = text.replace(/\s+/g, ' ').trim().replace(/[.!?]+$/, '');
  if (!s) return null;

  const send = /^(?:please\s+)?(?:send|email)(?:\s+(?:this|the|that))?(?:\s+(?:report|chart|graph|email|pack|it))?\s+(?:to|:)\s*/i.exec(s);
  if (send) {
    const rest = s.slice(send[0].length);
    const m = EMAIL.exec(rest);
    if (m) {
      const after = rest.slice(m[0].length).trim();
      if (/^(?:please)?[.!?]*$/i.test(after)) return { kind: 'send', to: m[1].toLowerCase() };
    }
  }

  if (/^(?:please\s+)?remind\s+me\s+/i.test(s)) {
    const rest = s.replace(/^(?:please\s+)?remind\s+me\s+/i, '');
    if (/\bin\s+\d+\s*(?:minutes?|mins?|hours?|hrs?)\b/i.test(rest)) return null;
    const tom = /^(?:tomorrow)(?:\s+(?:to|about)\s+(.+))?$/i.exec(rest);
    if (tom) return { kind: 'remind', when: addDays(today, 1), what: whatOf(tom[1]) };
    const inDays = /^in\s+(\d+)\s+days?(?:\s+(?:to|about)\s+(.+))?$/i.exec(rest);
    if (inDays) {
      const n = Number(inDays[1]);
      if (n >= 1 && n <= 90) return { kind: 'remind', when: addDays(today, n), what: whatOf(inDays[2]) };
    }
    const week = /^next\s+week(?:\s+(?:to|about)\s+(.+))?$/i.exec(rest);
    if (week) return { kind: 'remind', when: addDays(today, 7), what: whatOf(week[1]) };
    const named = /^(?:on\s+|this\s+)?(monday|tuesday|wednesday|thursday|friday|saturday|sunday)(?:\s+(?:to|about)\s+(.+))?$/i.exec(rest);
    if (named) return { kind: 'remind', when: nextNamedDay(today, named[1]), what: whatOf(named[2]) };
    const iso = /^(?:on\s+)?(\d{4}-\d{2}-\d{2})(?:\s+(?:to|about)\s+(.+))?$/i.exec(rest);
    if (iso) return { kind: 'remind', when: iso[1], what: whatOf(iso[2]) };
    return null;
  }

  if (
    /^(?:please\s+)?(?:make(?:\s+me)?(?:\s+a)?|put(?:\s+(?:that|this|it))?(?:\s+in(?:to)?)?|write(?:\s+(?:that|this|it))?(?:\s+up)?)\s+(?:a\s+|this\s+|that\s+)?report(?:\s+(?:of|from)\s+(?:that|this|it))?$/i.test(s)
    || /^(?:please\s+)?put\s+(?:that|this|it)\s+in(?:to)?\s+a\s+report$/i.test(s)
    || /^(?:please\s+)?make\s+(?:me\s+)?(?:a\s+)?report$/i.test(s)
    || /^(?:please\s+)?write\s+(?:that|this|it)\s+up(?:\s+as\s+a\s+report)?$/i.test(s)
    || /^a report$/i.test(s)
  ) return { kind: 'report' };

  return null;
}

/** A report from a selected answer uses its saved results. A standalone request keeps the latest-chart default. */
export function reportInputOf(o: { charts: Chart[]; results: DataResult[]; reports?: ConvReport[] }, ids?: readonly string[]): { title: string; sections: Partial<ReportSection>[] } | null {
  const charts = o.charts.filter(c => c.versions.length).reverse().sort((a, b) => b.at - a.at);
  const results = new Map(o.results.map(r => [r.id, r]));
  const chosen = ids ? [...new Set(ids)] : [charts[0] ? chartNow(charts[0]).resultId : latestSaved(o.results)?.id];
  if (!chosen.length) return null;
  const sections: Partial<ReportSection>[] = [];
  const titles: string[] = [];
  for (const id of chosen) {
    const result = id ? results.get(id) : undefined;
    if (!result) return null;
    const chart = charts.find(c => chartNow(c).resultId === id);
    if (!chart) {
      titles.push(result.title || 'The figures');
      sections.push({kind:'table', heading:result.title || 'The figures', resultId:result.id});
      continue;
    }
    const spec = chartNow(chart);
    const heading = spec.title || result.title || 'The chart';
    titles.push(heading);
    const section: Partial<ReportSection> = {kind:'chart', heading, chartId:chart.id};
    sections.push(section);
    const series = seriesOf(spec, results);
    const finding = 'why' in series ? undefined : series.finding ?? findingOf(spec, series)?.text;
    if (finding) {
      if (chosen.length === 1) sections.push({kind:'finding', heading:'What it shows', text:finding, evidence:[result.id]});
      else Object.assign(section, {text:finding, evidence:[result.id]});
    }
  }
  return {title:[...new Set(titles)].join(' · ').slice(0,140), sections};
}
