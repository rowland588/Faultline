import type { PaceTodoRow } from '../db/rows';
import { outcomePattern, measureActionOutcome, outcomeSignature } from '../lib/actionOutcome';
import type { Chart, DataResult } from '../lib/data/outputs';
import type { ToolStudy } from '../lib/study';

const line = 'room-demo';
const project = 'room-demo-recovery';
const product = 'Standard carton';
const appliedOn = '2026-11-12';
const action: PaceTodoRow = {
  id: 'demo-guide-action', projectId: project, workspaceId: line,
  what: 'Set and lock the carton infeed guide', who: 'Alex Rivera', where: 'Carton packer',
  why: 'Trial a fixed setting for the guide', when: appliedOn, state: 'done', doneOn: appliedOn,
  createdAt: Date.UTC(2026, 10, 10), updatedAt: Date.UTC(2026, 10, 12),
};

function shift(id: string, date: string, goodPacks: number, jamMinutes: number): ToolStudy {
  const fileName = 'demo-carton-' + date + '.csv';
  const at = Date.parse(date + 'T18:00:00Z');
  return {
    id, projectId: project, workspaceId: line, product, name: fileName, tool: 'doc',
    createdAt: at, startedAt: at, updatedAt: at, uses: [],
    facts: { recoveryLoss: { fileName, input: {
      sigmaMinutes: 400, goodPacks,
      economics: { crew: 4, wagePencePerHour: 1500, burdenThousandths: 1000, ratePerMin: 40 },
      ledger: [
        { family: 'efficiency', minutes: jamMinutes, label: 'Carton guide jams', reasonCode: 'guide-jam' },
        { family: 'efficiency', minutes: 10, label: 'Other minor stops', reasonCode: 'minor' },
      ],
    } } },
  };
}

// Fictional shift records in the room only. A later reading enters this comparison on request.
const before = shift('demo-carton-before', '2026-11-10', 14000, 40);
const firstTrial = shift('demo-carton-first-trial', '2026-11-13', 13760, 52);
const after = shift('demo-carton-after', '2026-11-14', 15040, 14);
const plan = {
  metric: 'loss_rate' as const, lossReason: 'guide-jam', appliedOn,
  baselineId: before.id, baselineDate: '2026-11-10', baselineProduct: product,
  followupId: after.id, followupDate: '2026-11-14', followupProduct: product,
};

export function roomOutcome(includeFollowup: boolean) {
  const outcome = measureActionOutcome(action, plan, includeFollowup ? [before, after] : [before], line, plan.followupDate);
  const trial = includeFollowup ? measureActionOutcome(action, { ...plan, followupId: firstTrial.id, followupDate: '2026-11-13' }, [before, firstTrial], line, plan.followupDate) : undefined;
  const pattern = trial && outcomePattern(plan.metric,outcome,[{...trial,superseded:false,sameBasis:true}]);
  const readings = [
    { stage: 'Baseline', reading: outcome.baseline }, { stage: 'First trial', reading: trial?.followup }, { stage: 'Follow-up', reading: outcome.followup },
  ].flatMap(({ stage, reading }) => reading ? [{
    label: stage + ' · ' + reading.date, source: reading.source, id: reading.id, value: reading.value,
    basis: [reading.product, reading.scheduledMinutes + ' scheduled minutes'].filter(Boolean).join(' · '),
  }] : []);
  const unit = 'min/scheduled hour';
  const title = 'Carton guide jam minutes per scheduled hour';
  const result: DataResult = {
    id: 'demo-action-rate', title, at: 0,
    source: { kind: 'dataset', id: 'demo-carton-shifts', name: 'Fictional carton packer shifts' },
    query: { groupBy: ['shift'], measures: [{ op: 'max', column: 'jam minutes per scheduled hour' }] },
    result: {
      sheet: 'Carton packer', groupBy: ['Shift'], measures: [unit], totals: [null],
      rowsScanned: readings.length, rowsMatched: readings.length, groupsTotal: readings.length,
      groups: readings.map(r => ({ key: [r.label], values: [r.value], rows: 1, refs: [r.id] })),
      notes: outcome.limits, skipped: [],
    },
  };
  const chart: Chart = {
    id: 'demo-guide-rate-chart', at: 0, versions: [{ resultId: result.id, type: 'line', measure: 0,
      title, unit, yLabel: 'Minutes per scheduled hour' }],
  };
  return { action, outcome, pattern, readings, chart, results: new Map([[result.id, result]]) };
}

export function roomOutcomeWords(followup: boolean) {
  const { action, readings, outcome, pattern } = roomOutcome(followup);
  if (!readings.length) return outcome.summary;
  if (followup && outcome.status !== 'compared') return [outcome.summary, ...outcome.limits].join(' ');
  return followup && readings.length === 3
    ? 'Guide jams took ' + readings[0].value + ' minutes per scheduled hour before the change and ' +
      readings[2].value + ' after the revised trial. The first trial was worse at ' + readings[1].value + '. All three shifts are on the chart. ' + pattern?.summary + ' Say “animate this” to brief the team from this chart.'
    : action.who + ' tried a fixed guide setting on the carton packer. The baseline was ' + readings[0].value +
      ' jam minutes per scheduled hour. Bring in the follow-up shift to check what changed.';
}

// The same reviewed shift, amended later. Neither reading changes the room chart.
export function roomShiftAmendment() {
  const revised = shift(after.id,plan.followupDate,15040,22);
  const sources = [before,revised];
  const linked = {...plan, followupSignature:outcomeSignature(after,plan)};
  return {
    recorded:measureActionOutcome(action,linked,sources,line,plan.followupDate).followup?.value,
    updated:measureActionOutcome(action,plan,sources,line,plan.followupDate).followup?.value,
  };
}
