import type { ConvReport, ReportSection } from './outputs';
import type { Page } from '../../colleague/work/Sheet';

export type StrategyRef = { conversation: string; id: string; version: number };
export type StrategyRequest = { create: true } | { source: StrategyRef; additional?: unknown[] };

export function strategyIntent(words: string) {
  if (!/\ba3\b/i.test(words) || !/\b(?:strategy|strategic|lever tree|(?:five|5) conditions)\b/i.test(words) ||
      /\b(?:don't|don’t|do not|without|no A3|instead of|problem solving|investigation|training|slides|A4|portrait)\b/i.test(words)) return;
  const request = words.trim().replace(/^(?:luna[, ]+)?(?:please )?(?:(?:can|could|would) you )?(?:please )?/i,'');
  if (/^(?:change|replace|update|edit|revise|correct|rewrite|amend)\b/i.test(request)) return 'revise';
  if (/^(?:make|build|create|prepare|draft|write|produce|design|develop|generate|give|turn|I (?:need|want))\b/i.test(request)) return 'create';
}

export const strategyInstructions = 'Use build_report once with form report and six text sections. Start with heading Purpose and the site purpose. For the five conditions use each condition as a heading and put one or two concrete proposed departmental steps in its text, one per line. Keep the purpose under 140 characters, each condition under 90 and each step under 100. No tables, numbering, assignments or private notes. These are proposals for discussion.';

export function strategySections(sections: readonly Partial<ReportSection>[]) {
  const [purpose, ...branches] = sections;
  if (branches.length !== 5 || !/^(?:site )?purpose$/i.test(purpose.heading?.trim() ?? '') ||
      !purpose.text?.trim() || purpose.text.length > 140 ||
      new Set(branches.map(s => s.heading?.trim().toLowerCase())).size !== 5) return false;
  return sections.every((s,index) => {
    if (s.kind !== 'text' || !s.heading?.trim() || !s.text?.trim() || s.heading.length > 90 ||
      s.chartId || s.resultId || s.studyId || s.picture || s.evidence?.length || s.photos?.length ||
      s.drawing || s.actions?.length || s.panels?.length || s.calcs?.length || s.unbacked?.length) return false;
    const steps = s.text.trim().split(/\n+/);
    return !index || (steps.length <= 2 && steps.every(step => step.trim() && step.length <= 100));
  });
}

export function strategyPage(report: ConvReport): Page | undefined {
  if (!report.strategy || report.form !== 'report' || !strategySections(report.sections)) return;
  return {
    title:report.title, outcome:report.sections[0].text ?? '',
    branches:report.sections.slice(1).map(s => ({
      condition:s.heading, steps:(s.text ?? '').trim().split(/\n+/).map(x=>x.trim()),
    })),
    layout:{
      subtitle:'Five conditions for success and proposed departmental steps',
      date:new Date(report.updated).toISOString().slice(0,10),
      foot:'For discussion\nVersion ' + report.version,
    },
  };
}

type Edit = { sectionId?: string; section?: Partial<ReportSection> };
const counts: Record<string, number> = { one:1, two:2, both:2, three:3, four:4, five:5, six:6 };

// Respect an explicit count and numbered branches independently of the proposed changes.
// The purpose is section zero. The five printed conditions are numbered from one.
function matchesRequest(words: string, report: ConvReport, ids: Set<string>) {
  const count = /\b(one|two|both|three|four|five|six|\d+)\s+(?:of (?:the|these) )?(?:changes?|edits?|corrections?|conditions?|branches|sections?)\b/i.exec(words)?.[1].toLowerCase();
  if (count && (counts[count] ?? Number(count)) !== ids.size) return false;
  const targets = new Set<number>();
  for (const match of words.matchAll(/\b(?:conditions?|branches|branch)\s+(?:no\.?\s*)?#?(\d+(?:\s*(?:,\s*(?:and\s+)?|and\s+|&\s*)#?\d+)*)\b/gi)) {
    for (const n of match[1].match(/\d+/g) ?? []) targets.add(Number(n));
  }
  if (targets.size && (targets.size !== ids.size || [...targets].some(n => !n || !ids.has(report.sections[n]?.id)))) return false;
  return true;
}

// Build the finished edition before any write. Section IDs stay stable across editions.
export function reviseStrategy(report: ConvReport, changes: readonly Edit[], words: string) {
  if (!report.strategy || report.form !== 'report' || !changes.length || changes.length > report.sections.length) return;
  const next = report.sections.map(s => ({...s}));
  const byId = new Map(next.map(s => [s.id,s]));
  if (byId.size !== next.length) return;
  const ids = new Set<string>();
  for (const {sectionId, section:patch} of changes) {
    if (!sectionId || ids.has(sectionId) || !patch || Object.keys(patch).some(k => !['heading','text','kind'].includes(k)) ||
        (patch.kind !== undefined && patch.kind !== 'text')) return;
    const target = byId.get(sectionId);
    if (!target) return;
    let changed = false;
    for (const key of ['heading','text'] as const) {
      const value = patch[key];
      if (value === undefined) continue;
      if (typeof value !== 'string' || !value.trim()) return;
      if (target[key]?.trim() !== value.trim()) {
        target[key] = value.trim();
        changed = true;
      }
    }
    if (!changed) return;
    ids.add(sectionId);
  }
  return matchesRequest(words,report,ids) && strategySections(next) ? next : undefined;
}
