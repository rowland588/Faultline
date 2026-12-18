import type { PaceLineRow, PaceTodoRow } from '../db/rows';
import type { TestItem } from '../lib/testing';
import type { ToolStudy } from '../lib/study';
import { outcomeLine } from '../db/actionOutcome';
import { outcomePattern, earlierOutcomes, measureActionOutcome, outcomeReadingText, outcomeScope, planFromNote } from '../lib/actionOutcome';

export function measuredActionRows(
  projectId: string,
  steps: readonly PaceTodoRow[],
  items: readonly TestItem[],
  allStudies: readonly ToolStudy[],
  lines: readonly PaceLineRow[],
  workspaces: readonly { id: string; name?: string }[],
  workspaceId?: string
) {
  const studies = allStudies.filter((s) => s.projectId === projectId && !s.deletedAt);
  return steps
    .filter((a) => a.projectId === projectId && (!workspaceId || outcomeLine(a, lines) === workspaceId))
    .flatMap((action) => {
      const plan = planFromNote(
        items.find((i) => i.projectId === projectId && i.id === outcomeScope(action.id))
      );
      const origin = action.sources?.some(
        (ref) => ref.kind === 'study' && studies.some((s) => s.id === ref.id && s.facts.recoveryLoss)
      );
      if (!plan && !origin) return [];
      const lineId = outcomeLine(action, lines);
      const line =
        lines.find((l) => l.workspaceId === lineId)?.name || workspaces.find((w) => w.id === lineId)?.name;
      const rows: [string, string][] = [
        ['Action', action.what],
        ['Owner', action.who || 'Unassigned'],
        ['Line', line || 'Unassigned'],
      ];
      if (action.due) rows.push(['Due', action.due]);
      if (plan?.appliedOn) rows.push(['Applied on', plan.appliedOn]);
      const previous = earlierOutcomes(action, items, studies, lineId);
      if (plan) {
        const read = measureActionOutcome(action, plan, studies, lineId);
        rows.push(['Metric', read.metricLabel], ['Comparison', read.summary]);
        if (read.baseline) rows.push(['Baseline', outcomeReadingText(read.baseline, read.unit)]);
        if (read.followup) rows.push(['Follow-up', outcomeReadingText(read.followup, read.unit)]);
        rows.push(['Evidence limits', read.limits.join(' ')]);
        const pattern = outcomePattern(plan.metric,read,previous);
        if (pattern) rows.push(['Across shifts',pattern.summary]);
      } else rows.push(['Comparison', 'No baseline and follow-up have been linked to this action.']);
      const history = previous.map(earlier => {
        const facts: [string, string][] = [
          ['Earlier measurement', action.what], ['Metric', earlier.metricLabel],
          ['Comparison', earlier.summary],
        ];
        if (earlier.date) facts.push(['Follow-up date', earlier.date]);
        if (earlier.baseline) facts.push(['Baseline', outcomeReadingText(earlier.baseline, earlier.unit)]);
        if (earlier.followup) facts.push(['Follow-up', outcomeReadingText(earlier.followup, earlier.unit)]);
        facts.push(['Evidence limits', earlier.limits.join(' ')]);
        return {kind: 'facts' as const, rows: facts};
      });
      return [{ kind: 'facts' as const, rows }, ...history];
    });
}
