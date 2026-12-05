import type { ToolStudy } from '../lib/study';
import { runLossEngine } from '../lib/lossEngine';

export type ShiftWatch = { baselineId: string; lineId: string };

export function shiftComparison(studies: ToolStudy[], watch: ShiftWatch) {
  const runs = studies.flatMap(s => !s.deletedAt && s.workspaceId === watch.lineId && s.facts.recoveryLoss ? [{ id: s.id, createdAt: s.createdAt, loss: s.facts.recoveryLoss }] : [])
    .sort((a, b) => a.createdAt - b.createdAt || a.id.localeCompare(b.id));
  const baseline = runs.find(s => s.id === watch.baselineId);
  const latest = runs[runs.length - 1];
  if (!baseline || !latest) return undefined;
  const read = (s: typeof runs[number]) => {
    const loss = s.loss;
    return { id: s.id, source: loss.fileName, value: runLossEngine(loss.input).oee * 100 };
  };
  return { baseline: read(baseline), latest: read(latest) };
}
