import { useEffect, useState } from 'react';
import type { PaceLineRow, PaceTodoRow } from '../db/rows';
import { outcomeLine, outcomeSources, readOutcomeInputs, saveOutcomePlan, type OutcomeSource } from '../db/actionOutcome';
import {
  measureActionOutcome,
  earlierOutcomes,
  outcomePattern,
  outcomeReadingText,
  OUTCOME_METRICS,
  outcomeScope,
  planFromNote,
  type OutcomeMetric,
  type OutcomePlan,
} from '../lib/actionOutcome';

export function ActionOutcomePanel({
  action,
  lines,
  editable,
}: {
  action: PaceTodoRow;
  lines: PaceLineRow[];
  editable: boolean;
}) {
  const [open, setOpen] = useState(false);
  return (
    <details className="action-progress" onToggle={(e) => setOpen(e.currentTarget.open)}>
      <summary>Measured outcome</summary>
      {open && action.projectId && (
        <OutcomeEditor key={action.id} action={action} projectId={action.projectId} lines={lines} editable={editable} />
      )}
    </details>
  );
}

function OutcomeEditor({
  projectId,
  action,
  lines,
  editable,
}: {
  projectId: string;
  action: PaceTodoRow;
  lines: PaceLineRow[];
  editable: boolean;
}) {
  const [shifts, setShifts] = useState<OutcomeSource[]>([]);
  const [plan, setPlan] = useState<OutcomePlan>();
  const [history, setHistory] = useState<ReturnType<typeof earlierOutcomes>>([]);
  const [message, setMessage] = useState('');
  const [saving, setSaving] = useState(false);
  const line = outcomeLine(action, lines);
  useEffect(() => {
    let live = true;
    void readOutcomeInputs(projectId)
      .then(({ studies, notes }) => {
        if (!live) return;
        const sources = outcomeSources(action, studies, line);
        setShifts(sources);
        setHistory(earlierOutcomes(action, notes, sources, line));
        const origin = action.sources?.find((r) => r.kind === 'study' && sources.some((s) => s.id === r.id));
        setPlan(
          planFromNote(notes.find((n) => n.id === outcomeScope(action.id))) ?? {
            metric: 'oee',
            baselineId: origin?.id ?? '',
          }
        );
      })
      .catch(() => {
        if (live) setMessage('Could not load measurements.');
      });
    return () => {
      live = false;
    };
  }, [projectId, line, action]);
  if (!plan) return <p role="status">{message || 'Loading measurements…'}</p>;
  const comparison = measureActionOutcome(action, plan, shifts, line);
  const pattern = plan.followupSignature && outcomePattern(plan.metric, comparison, history);
  const change = (delta: Partial<OutcomePlan>) => {
    setMessage('');
    setPlan({ ...plan, ...delta, baselineSignature: undefined, followupSignature: undefined, baselineFile: undefined, followupFile: undefined });
  };
  const save = async () => {
    setSaving(true);
    setMessage('');
    try {
      await saveOutcomePlan(projectId, action.id, plan, shifts);
      const saved = await readOutcomeInputs(projectId);
      setShifts(outcomeSources(action, saved.studies, line));
      setHistory(earlierOutcomes(action, saved.notes, saved.studies, line));
      setPlan(planFromNote(saved.notes.find((n) => n.id === outcomeScope(action.id))));
      setMessage('Measurement links saved.');
    } catch (e) {
      setMessage(e instanceof Error ? e.message : 'Could not save measurements.');
    } finally {
      setSaving(false);
    }
  };
  const reasons = new Map<string, string>();
  const base = shifts.find((s) => s.id === plan.baselineId);
  for (const row of base?.facts.recoveryLoss?.input.ledger ?? [])
    reasons.set(
      row.reasonCode || row.label,
      row.label + (row.reasonCode && row.reasonCode !== row.label ? ' (' + row.reasonCode + ')' : '')
    );
  if (plan.lossReason && !reasons.has(plan.lossReason)) reasons.set(plan.lossReason, plan.lossReason);
  const fields = (['baseline', 'followup'] as const).map((side) => {
    const label = side === 'baseline' ? 'Baseline' : 'Follow-up';
    const id = side === 'baseline' ? 'baselineId' : 'followupId',
      date = side === 'baseline' ? 'baselineDate' : 'followupDate',
      product = side === 'baseline' ? 'baselineProduct' : 'followupProduct';
    return (
      <div key={side}>
        <label className="cw-f">
          {label} shift
          <select
            value={plan[id] || ''}
            onChange={(e) => change({ [id]: e.target.value, [date]: '', [product]: '' })}
          >
            <option value="">Choose a saved shift</option>
            {shifts.map((s) => (
              <option key={s.id} value={s.id}>
                {s.facts.recoveryLoss.fileName}
              </option>
            ))}
          </select>
        </label>
        {plan[id] && (
          <>
            <label className="cw-f">
              {label} date
              <input
                type="date"
                value={plan[date] || ''}
                onChange={(e) => change({ [date]: e.target.value })}
              />
            </label>
            <label className="cw-f">
              {label} product mix
              <input
                value={plan[product] || ''}
                maxLength={120}
                onChange={(e) => change({ [product]: e.target.value })}
              />
            </label>
          </>
        )}
      </div>
    );
  });
  return (
    <div>
      {editable && (
        <fieldset disabled={saving} className="ax-fs">
          <label className="cw-f">
            Outcome metric
            <select value={plan.metric} onChange={(e) => change({ metric: e.target.value as OutcomeMetric })}>
              {Object.entries(OUTCOME_METRICS).map(([k, m]) => (
                <option key={k} value={k}>
                  {m.label}
                </option>
              ))}
            </select>
          </label>
          <label className="cw-f">
            Applied on
            <input
              type="date"
              value={plan.appliedOn || ''}
              onChange={(e) => change({ appliedOn: e.target.value })}
            />
          </label>
          {fields[0]}
          {plan.metric === 'loss_rate' && (
            <label className="cw-f">
              Loss reason
              <select value={plan.lossReason || ''} onChange={(e) => change({ lossReason: e.target.value })}>
                <option value="">Choose a loss from the baseline</option>
                {[...reasons].map(([code, label]) => (
                  <option key={code} value={code}>
                    {label}
                  </option>
                ))}
              </select>
            </label>
          )}
          {fields[1]}
          {comparison.sourceChanged && (
            <button type="button" className="btn btn-sm" onClick={() => change({})}>
              Review updated shifts
            </button>
          )}
          <button
            type="button"
            className="btn btn-sm"
            disabled={!plan.baselineId || saving || comparison.sourceChanged}
            onClick={() => void save()}
          >
            Save measurement links
          </button>
        </fieldset>
      )}
      <p>
        <b>{comparison.summary}</b>
      </p>
      {comparison.baseline && <p>Baseline · {outcomeReadingText(comparison.baseline, comparison.unit)}</p>}
      {comparison.followup && <p>Follow-up · {outcomeReadingText(comparison.followup, comparison.unit)}</p>}
      {comparison.limits.map((l) => (
        <p key={l} className="sub">
          {l}
        </p>
      ))}
      {pattern && <p data-outcome-pattern=""><strong>Across shifts</strong> · {pattern.summary}</p>}
      {history.length > 0 && <details>
        <summary>Earlier measurements ({history.length})</summary>
        <ul>{history.map(reading => <li key={reading.id}>
          <strong>{reading.date || reading.followup?.source || reading.metricLabel}</strong>
          <p>{reading.summary}</p>
          {reading.baseline && <p>Baseline · {outcomeReadingText(reading.baseline, reading.unit)}</p>}
          {reading.followup && <p>Follow-up · {outcomeReadingText(reading.followup, reading.unit)}</p>}
          <small>{reading.limits.join(' ')}</small>
        </li>)}</ul>
      </details>}
      {message && <p role="status">{message}</p>}
    </div>
  );
}
