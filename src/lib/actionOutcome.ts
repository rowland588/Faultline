import type { PaceTodoRow } from '../db/rows';
import type { TestItem } from './testing';
import type { ToolStudy } from './study';
import { runLossEngine } from './lossEngine';

export const OUTCOME_METRICS = {
  oee: { label: 'Shift OEE', unit: '%', deltaUnit: 'percentage points' },
  good_rate: {
    label: 'Good output rate',
    unit: 'good packs/available min',
    deltaUnit: 'good packs/available min',
  },
  loss_rate: { label: 'Named loss rate', unit: 'min/scheduled h', deltaUnit: 'min/scheduled h' },
} as const;
export type OutcomeMetric = keyof typeof OUTCOME_METRICS;
export interface OutcomePlan {
  metric: OutcomeMetric;
  baselineId: string;
  followupId?: string;
  appliedOn?: string;
  baselineDate?: string;
  followupDate?: string;
  baselineProduct?: string;
  followupProduct?: string;
  lossReason?: string;
  baselineSignature?: string;
  followupSignature?: string;
}
export interface OutcomeReading {
  id: string;
  source: string;
  reasonLabel?: string;
  value: number;
  scheduledMinutes: number;
  availableMinutes: number;
  rate: number;
  plannedTime: boolean;
  date?: string;
  product?: string;
}
export interface ActionOutcome {
  status: 'missing' | 'limited' | 'compared';
  metricLabel: string;
  unit: string;
  baseline?: OutcomeReading;
  followup?: OutcomeReading;
  delta?: number;
  summary: string;
  limits: string[];
}
export { isOutcomeNote, outcomeScope } from './actionOutcomeScope';
import { isOutcomeNote, outcomeScope } from './actionOutcomeScope';

export function planFromNote(note: TestItem | undefined): OutcomePlan | undefined {
  if (!note || note.deletedAt || note.kind !== 'note' || !isOutcomeNote(note.testId)) return;
  try {
    const p: unknown = JSON.parse(note.note ?? '');
    if (
      !p ||
      typeof p !== 'object' ||
      !('metric' in p) ||
      typeof p.metric !== 'string' ||
      !Object.prototype.hasOwnProperty.call(OUTCOME_METRICS, p.metric) ||
      !('baselineId' in p) ||
      typeof p.baselineId !== 'string'
    )
      return;
    for (const k of [
      'followupId',
      'appliedOn',
      'baselineDate',
      'followupDate',
      'baselineProduct',
      'followupProduct',
      'lossReason',
      'baselineSignature',
      'followupSignature',
    ]) {
      if (k in p && typeof (p as Record<string, unknown>)[k] !== 'string') return;
    }
    return p as OutcomePlan;
  } catch {
    return;
  }
}
const normal = (s?: string) => (s ?? '').trim().toLowerCase().replace(/\s+/g, ' ');
export const validOutcomeDay = (v: string) =>
  /^\d{4}-\d{2}-\d{2}$/.test(v) &&
  Number.isFinite(Date.parse(v)) &&
  new Date(v).toISOString().slice(0, 10) === v;

/** Preserve the measured inputs that were linked, independently of edits to titles or notes. */
export function outcomeSignature(study: ToolStudy | undefined, plan: OutcomePlan) {
  const x = study?.facts.recoveryLoss?.input;
  if (!x) return undefined;
  const reason = normal(plan.lossReason);
  const minutes = x.ledger
    ?.filter((r) => normal(r.reasonCode || r.label) === reason)
    .map((r) => r.minutes)
    .sort((a, b) => a - b);
  return JSON.stringify(
    plan.metric === 'loss_rate'
      ? [x.sigmaMinutes, minutes]
      : [
          x.sigmaMinutes,
          x.goodPacks,
          x.structure?.breaksMinutes,
          x.structure?.plannedChangeoverMinutes,
          x.structure?.plannedCleanMinutes,
          plan.metric === 'oee' ? x.economics.ratePerMin : null,
        ]
  );
}

/** One reading per metric and pair of saved shifts. Correcting its metadata updates that reading. */
export function outcomeReviewId(actionId: string, plan: OutcomePlan) {
  return 'review:' + JSON.stringify([actionId, plan.metric, plan.baselineId, plan.followupId, plan.metric === 'loss_rate' ? plan.lossReason : '']);
}

export function earlierOutcomes(action: PaceTodoRow, notes: readonly TestItem[], studies: readonly ToolStudy[], lineId?: string) {
  const scope = outcomeScope(action.id);
  const own = notes.filter(note => note.projectId === action.projectId && note.testId === scope && !note.deletedAt);
  const current = planFromNote(own.find(note => note.id === scope));
  const currentId = current && outcomeReviewId(action.id, current);
  return own.flatMap(note => {
    const plan = planFromNote(note);
    if (!plan?.followupId || note.id === currentId || note.id !== outcomeReviewId(action.id, plan)) return [];
    return [{ id: note.id, date: plan.followupDate ?? '', ...measureActionOutcome(action, plan, studies, lineId) }];
  }).sort((a, b) => b.date.localeCompare(a.date) || a.id.localeCompare(b.id));
}

export function measureActionOutcome(
  action: Pick<PaceTodoRow, 'id' | 'projectId' | 'workspaceId'>,
  plan: OutcomePlan,
  studies: readonly ToolStudy[],
  workspaceId: string | undefined,
  asOf = new Date().toISOString().slice(0, 10)
): ActionOutcome {
  const metric = OUTCOME_METRICS[plan.metric];
  const limits: string[] = [];
  const line = action.workspaceId || workspaceId;
  function read(id: string | undefined, date?: string, product?: string): OutcomeReading | undefined {
    if (!line || !id || !action.projectId) return;
    const s = studies.find(
      (x) => !x.deletedAt && x.id === id && x.projectId === action.projectId && x.workspaceId === line
    );
    const loss = s?.facts.recoveryLoss;
    if (!s || !loss) return;
    try {
      const x = loss.input,
        result = runLossEngine(x);
      const availableMinutes = result.availableMinutes ?? x.sigmaMinutes;
      if (
        ![availableMinutes, x.sigmaMinutes, x.economics.ratePerMin].every(
          (n) => Number.isFinite(n) && n > 0
        ) ||
        !Number.isFinite(x.goodPacks) ||
        x.goodPacks < 0
      )
        return;
      let value: number;
      let reasonLabel: string | undefined;
      if (plan.metric === 'loss_rate') {
        const reason = normal(plan.lossReason);
        const rows = result.ledger.filter(
          (r) => reason && (normal(r.reasonCode) === reason || (!r.reasonCode && normal(r.label) === reason))
        );
        if (!rows.length || rows.some((r) => !Number.isFinite(r.minutes) || r.minutes < 0)) return;
        reasonLabel = rows[0].label;
        value = (rows.reduce((n, r) => n + r.minutes, 0) * 60) / x.sigmaMinutes;
      } else value = plan.metric === 'oee' ? result.oee * 100 : x.goodPacks / availableMinutes;
      if (!Number.isFinite(value)) return;
      return {
        id: s.id,
        source: loss.fileName,
        reasonLabel,
        value,
        scheduledMinutes: x.sigmaMinutes,
        availableMinutes,
        rate: x.economics.ratePerMin,
        plannedTime: result.availableMinutes !== undefined,
        date,
        product,
      };
    } catch {
      return;
    }
  }
  const baseline = read(plan.baselineId, plan.baselineDate, plan.baselineProduct);
  const followup = read(plan.followupId, plan.followupDate, plan.followupProduct);
  const reasonLabel = baseline?.reasonLabel || followup?.reasonLabel;
  const reason =
    reasonLabel && normal(reasonLabel) !== normal(plan.lossReason)
      ? reasonLabel + ' (' + plan.lossReason + ')'
      : plan.lossReason;
  const metricLabel = plan.metric === 'loss_rate' && reason ? metric.label + ' · ' + reason : metric.label;
  const base = { metricLabel, unit: metric.unit, baseline, followup, limits };
  if (!baseline || !followup) {
    if (!line) limits.push('The action has no production line.');
    if (!baseline) limits.push('A saved baseline for this metric and line is missing.');
    if (!followup) limits.push('A saved follow-up for this metric and line is missing.');
    if (plan.metric === 'loss_rate') limits.push('A missing reason row cannot establish zero loss.');
    return { ...base, status: 'missing', summary: 'Awaiting measurement.' };
  }
  for (const [label, id, original] of [
    ['baseline', plan.baselineId, plan.baselineSignature],
    ['follow-up', plan.followupId, plan.followupSignature],
  ] as const) {
    if (
      original &&
      outcomeSignature(
        studies.find((s) => s.id === id),
        plan
      ) !== original
    )
      limits.push(
        `The ${label} source measurements have changed since linking. Review the current figures and save the links again.`
      );
  }
  if (baseline.id === followup.id) limits.push('Choose two different shift records.');
  if (
    !plan.baselineDate ||
    !plan.followupDate ||
    !plan.appliedOn ||
    ![plan.baselineDate, plan.followupDate, plan.appliedOn].every(validOutcomeDay)
  )
    limits.push('Record both production dates and the date the change was applied.');
  else if (!(plan.baselineDate < plan.appliedOn && plan.appliedOn < plan.followupDate))
    limits.push('The production dates must establish a baseline before the change and a follow-up after it.');
  else if (plan.followupDate > asOf) limits.push('The follow-up date is in the future.');
  if (!normal(plan.baselineProduct) || !normal(plan.followupProduct))
    limits.push('Product mix has not been recorded for both shifts.');
  else if (normal(plan.baselineProduct) !== normal(plan.followupProduct))
    limits.push('The recorded product mixes differ.');
  if (plan.metric === 'oee' && baseline.rate !== followup.rate)
    limits.push('The rated speeds used to calculate OEE differ.');
  if (plan.metric !== 'loss_rate' && baseline.plannedTime !== followup.plannedTime)
    limits.push('The shifts use different available-time definitions.');
  if (limits.length) return { ...base, status: 'limited', summary: 'The shift readings are not comparable.' };
  const delta = Math.round((followup.value - baseline.value) * 10000) / 10000;
  limits.push(
    'One shift before and one after. This comparison cannot establish cause or a sustained improvement.'
  );
  return {
    ...base,
    status: 'compared',
    delta,
    summary:
      delta === 0
        ? 'No difference between these two shifts.'
        : `${metricLabel} ${delta > 0 ? 'rose' : 'fell'} by ${Math.abs(delta).toFixed(2)} ${metric.deltaUnit}.`,
  };
}

export function outcomeReadingText(read: OutcomeReading, unit: string) {
  return [
    read.value.toFixed(2) + ' ' + unit,
    read.source,
    read.date,
    read.product && 'Product mix: ' + read.product,
    `1 shift · ${read.scheduledMinutes} scheduled min · ${read.availableMinutes} available min`,
  ]
    .filter(Boolean)
    .join(' · ');
}
