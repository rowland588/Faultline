import type { ConvReport, ReportSection } from './outputs';
import type { Page } from '../../colleague/work/Sheet';

export type StrategyRef = { conversation: string; id: string; version: number };
export type StrategyRequest = { create: true } | { source: StrategyRef };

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
