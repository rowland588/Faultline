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
  baselineFile?: string;
  followupFile?: string;
}
export interface OutcomeReading {
  id: string;
  source: string;
  reasonLabel?: string;
  value: number;
  scheduledMinutes: number;
  availableMinutes?: number;
  rate?: number;
  plannedTime?: boolean;
  original?: boolean;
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
  sourceChanged?: boolean;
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
      'baselineFile',
      'followupFile',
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
    if (!plan?.followupId || note.id === currentId) return [];
    const review = outcomeReviewId(action.id, plan);
    const superseded = note.id.startsWith(review + ':prior:');
    if (note.id !== review && !superseded) return [];
    const result = measureActionOutcome(action, plan, studies, lineId);
    if (superseded) {
      result.summary = 'Superseded reading. Keep for history only.';
      if (result.status !== 'missing') result.status = 'limited';
      delete result.delta;
    }
    const sameBasis = !!current && current.metric === plan.metric &&
      current.baselineId === plan.baselineId && current.baselineDate === plan.baselineDate &&
      current.appliedOn === plan.appliedOn &&
      normal(current.baselineProduct) === normal(plan.baselineProduct) &&
      (plan.metric !== 'loss_rate' || normal(current.lossReason) === normal(plan.lossReason));
    return [{ sameBasis, superseded, id: note.id, date: plan.followupDate ?? '', ...result }];
  }).sort((a, b) => b.date.localeCompare(a.date) || a.id.localeCompare(b.id));
}

type PriorReading = ActionOutcome & { sameBasis: boolean; superseded: boolean };

// Each comparison is against the same reviewed baseline. Report direction by
// shift, never average percentages, infer coverage of unobserved shifts or
// give a second vote to a corrected edition.
export function outcomePattern(metric: OutcomeMetric, current: ActionOutcome, history: readonly PriorReading[]) {
  const prior = history.filter(r => r.sameBasis && !r.superseded);
  if (!prior.length || current.status !== 'compared') return;
  const seen = new Set<string>();
  const readings = [current, ...prior].flatMap(({ status, followup, delta }) => {
    if (status !== 'compared' || !followup?.date || delta === undefined || seen.has(followup.id)) return [];
    seen.add(followup.id);
    return [{ date: followup.date, value: followup.value, better: metric === 'loss_rate' ? delta < 0 : delta > 0 }];
  }).sort((a, b) => a.date.localeCompare(b.date));
  const changed = prior.filter(r => r.sourceChanged);
  const withheld = prior.filter(r => !r.sourceChanged && r.status !== 'compared').length;
  const improved = readings.filter(r => r.better).length;
  const count = readings.length;
  if (!count) return;
  const dates = new Set(readings.map(r => r.date));
  const mixed = improved > 0 && improved < count;
  const misses = readings.filter(r => !r.better);
  const lastMiss = misses[misses.length - 1];
  const verdict = changed.length || withheld ? 'review' : mixed ? 'mixed' :
    !improved ? 'no-gain' : dates.size > 1 ? 'repeated' : 'one-day';
  const check = changed.length
    ? 'Reconcile the revised posting with the shift log before judging the change.'
    : withheld ? 'Check the missing or incompatible shift records first.'
    : mixed ? 'Check the settings and stop log for changes in setup or how stops were coded. Repeat under matched conditions.'
    : !improved ? 'Check whether the change was in place and what else constrained the line.'
    : 'Repeat on another shift with the same product and time basis. Check for changes in staffing or settings.';
  const summary = [
    changed.length || withheld ? 'Review needed.' : mixed ? 'Mixed results.' :
      verdict === 'repeated' ? 'Gain repeated on the measured dates.' : '',
    improved+' of '+count+' comparable '+(count === 1 ? 'follow-up' : 'follow-ups')+' improved against the same baseline.',
    lastMiss ? 'No gain on '+lastMiss.date+' ('+lastMiss.value.toFixed(2)+' '+current.unit+').' : '',
    changed.length ? 'Changed source excluded for '+changed.map(r=>r.followup?.date||'an earlier shift').join(', ')+'.' : '',
    withheld ? 'The comparison excludes '+withheld+' other '+(withheld === 1 ? 'reading.' : 'readings.') : '',
    'These shifts alone cannot prove cause or sustained improvement.',
    check,
  ].filter(Boolean).join(' ');
  return { verdict, count, improved, changed: changed.length, withheld, dates: dates.size, summary };
}

function lossPerHour(minutes: readonly number[], scheduled: number) {
  if (!minutes.length || !minutes.every(v => Number.isFinite(v) && v >= 0)) return;
  const value = minutes.reduce((sum, v) => sum + v, 0) * 60 / scheduled;
  return Number.isFinite(value) ? value : undefined;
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
  let sourceChanged = false;
  function read(side: 'baseline' | 'followup'): OutcomeReading | undefined {
    const id = plan[`${side}Id`], date = plan[`${side}Date`], product = plan[`${side}Product`];
    if (!line || !id || !action.projectId) return;
    const s = studies.find(
      (x) => !x.deletedAt && x.id === id && x.projectId === action.projectId && x.workspaceId === line
    );
    const loss = s?.facts.recoveryLoss;
    if (!s || !loss) return;
    const signature = plan[`${side}Signature`];
    const source = plan[`${side}File`] || loss.fileName;
    try {
      let x = loss.input;
      // Older links already contain the inputs used for the reviewed metric.
      // Replay only after checking access to the source. Do not substitute a
      // new posting or present unrecorded details as part of the old shift.
      const changed = !!signature && outcomeSignature(s, plan) !== signature;
      if (changed) {
        sourceChanged = true;
        const label = side === 'baseline' ? 'baseline' : 'follow-up';
        limits.push(`The ${label} source measurements have changed since linking. Review the updated shift before using it.`);
        const saved: unknown = JSON.parse(signature);
        if (!Array.isArray(saved)) return;
        const [sigmaMinutes, output, breaks, changeover, clean, speed] = saved;
        if (!Number.isFinite(sigmaMinutes) || sigmaMinutes <= 0) return;
        if (plan.metric === 'loss_rate') {
          if (saved.length !== 2 || !Array.isArray(output)) return;
          const value = lossPerHour(output, sigmaMinutes);
          if (value === undefined) return;
          return { id, source, value, date, product, scheduledMinutes: sigmaMinutes, original: true };
        }
        if (saved.length !== 6 || ![breaks, changeover, clean].every(v => v === null || (Number.isFinite(v) && v >= 0))) return;
        x = { ...x, sigmaMinutes, goodPacks: output,
          structure: { breaksMinutes: breaks ?? undefined, plannedChangeoverMinutes: changeover ?? undefined,
            plannedCleanMinutes: clean ?? undefined },
          economics: { ...x.economics, ratePerMin: plan.metric === 'oee' ? speed : x.economics.ratePerMin } };
      }
      const result = runLossEngine(x);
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
        const lossRate = lossPerHour(rows.map(r => r.minutes), x.sigmaMinutes);
        if (lossRate === undefined) return;
        reasonLabel = rows[0].label;
        value = lossRate;
      } else value = plan.metric === 'oee' ? result.oee * 100 : x.goodPacks / availableMinutes;
      if (!Number.isFinite(value)) return;
      return {
        id: s.id,
        source,
        ...(changed ? { original: true } : {}),
        reasonLabel,
        value,
        scheduledMinutes: x.sigmaMinutes,
        availableMinutes,
        rate: changed && plan.metric !== 'oee' ? undefined : x.economics.ratePerMin,
        plannedTime: result.availableMinutes !== undefined,
        date,
        product,
      };
    } catch {
      return;
    }
  }
  const baseline = read('baseline');
  const followup = read('followup');
  const reasonLabel = baseline?.reasonLabel || followup?.reasonLabel;
  const reason =
    reasonLabel && normal(reasonLabel) !== normal(plan.lossReason)
      ? reasonLabel + ' (' + plan.lossReason + ')'
      : plan.lossReason;
  const metricLabel = plan.metric === 'loss_rate' && reason ? metric.label + ' · ' + reason : metric.label;
  const base = { metricLabel, unit: metric.unit, baseline, followup, limits, ...(sourceChanged ? { sourceChanged: true } : {}) };
  if (!baseline || !followup) {
    if (!line) limits.push('The action has no production line.');
    if (!baseline) limits.push('A saved baseline for this metric and line is missing.');
    if (!followup) limits.push('A saved follow-up for this metric and line is missing.');
    if (plan.metric === 'loss_rate') limits.push('A missing reason row cannot establish zero loss.');
    return { ...base, status: 'missing', summary: 'Awaiting measurement.' };
  }
  if (sourceChanged)
    return { ...base, status: 'limited', summary: 'Original readings shown. Review the changed source before comparing.' };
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
    read.original && 'As recorded',
    read.value.toFixed(2) + ' ' + unit,
    read.source,
    read.date,
    read.product && 'Product mix: ' + read.product,
    `1 shift · ${read.scheduledMinutes} scheduled min`,
    read.availableMinutes !== undefined && `${read.availableMinutes} available min`,
  ]
    .filter(Boolean)
    .join(' · ');
}
