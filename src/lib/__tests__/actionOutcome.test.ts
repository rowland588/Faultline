import { describe, expect, it } from 'vitest';
import { measureActionOutcome, outcomeSignature, type OutcomePlan } from '../actionOutcome';
import type { ToolStudy } from '../study';
const action = { id: 'a', projectId: 'p', workspaceId: 'line' };
const plan: OutcomePlan = {
  metric: 'loss_rate',
  lossReason: 'guide-jam',
  baselineId: 'b',
  followupId: 'f',
  baselineDate: '2025-02-01',
  appliedOn: '2025-02-03',
  followupDate: '2025-02-04',
  baselineProduct: 'Cartons',
  followupProduct: 'Cartons',
};
function shift(id: string, loss: number, over: Partial<ToolStudy> = {}): ToolStudy {
  return {
    id,
    tool: 'doc',
    projectId: 'p',
    workspaceId: 'line',
    name: id,
    startedAt: 1,
    createdAt: 1,
    updatedAt: 1,
    uses: [],
    facts: {
      recoveryLoss: {
        fileName: id + '.csv',
        input: {
          sigmaMinutes: 400,
          structure: { breaksMinutes: 40 },
          goodPacks: 1000,
          economics: { crew: 4, ratePerMin: 40, wagePencePerHour: 1000, burdenThousandths: 1000 },
          ledger: [
            { family: 'efficiency', minutes: loss, reasonCode: 'guide-jam', label: 'Carton guide' },
            { family: 'waste', minutes: 143, reasonCode: 'other', label: 'Offcuts' },
          ],
        },
      },
    },
    ...over,
  };
}
const baseline = shift('b', 40),
  after = shift('f', 14);
const read = (p: Partial<OutcomePlan> = {}, studies: ToolStudy[] = [baseline, after]) =>
  measureActionOutcome(action, { ...plan, ...p }, studies, 'line');
describe('measured action outcomes', () => {
  it('normalises only the named loss by scheduled exposure, and prints the sample limitation', () => {
    expect(read()).toMatchObject({
      status: 'compared',
      baseline: { value: 6, scheduledMinutes: 400, availableMinutes: 360 },
      followup: { value: 2.1 },
      delta: -3.9,
    });
    expect(read().limits.join(' ')).toContain('cannot establish cause or a sustained improvement');
    expect(read().summary).not.toMatch(/caused|saved|ROI|£|payback/i);
    const future = measureActionOutcome(action, plan, [baseline, after], 'line', '2025-02-03');
    expect(future.status).toBe('limited');
    expect(future.delta).toBeUndefined();
    expect(read({ metric: 'good_rate' }).baseline?.value).toBeCloseTo(1000 / 360);
    expect(read({ metric: 'oee' }).baseline?.value).toBeCloseTo((1000 / (360 * 40)) * 100);
  });
  it('compares a recorded zero but never infers zero from an omitted reason, another line or another project', () => {
    const zero = shift('f', 0);
    expect(read({}, [baseline, zero])).toMatchObject({ status: 'compared', delta: -6 });
    const omitted = shift('f', 0);
    omitted.facts.recoveryLoss!.input.ledger!.shift();
    for (const other of [
      omitted,
      shift('f', 0, { workspaceId: 'other' }),
      shift('f', 0, { projectId: 'other' }),
      shift('f', 0, { deletedAt: 2 }),
    ]) {
      expect(read({}, [baseline, other])).toMatchObject({ status: 'missing' });
      expect(read({}, [baseline, other]).delta).toBeUndefined();
    }
  });
  it('withholds a change claim for mixed products, incomplete dates, duplicate sources or incompatible OEE definitions', () => {
    for (const p of [
      { followupProduct: 'Bottles' },
      { baselineProduct: '' },
      { appliedOn: '' },
      { baselineDate: '2025-02-04' },
      { followupId: 'b' },
    ])
      expect(read(p)).toMatchObject({ status: 'limited' });
    const retuned = shift('f', 14);
    retuned.facts.recoveryLoss!.input.economics.ratePerMin = 80;
    expect(read({ metric: 'oee' }, [baseline, retuned])).toMatchObject({ status: 'limited' });
    const shorter = shift('f', 14);
    delete shorter.facts.recoveryLoss!.input.structure;
    expect(read({ metric: 'good_rate' }, [baseline, shorter])).toMatchObject({ status: 'limited' });
  });
  it('requires re-review when a linked measurement changes and tolerates unrelated edit timestamps', () => {
    const stamp = outcomeSignature(after, plan);
    expect(read({ followupSignature: stamp }, [baseline, { ...after, updatedAt: 20 }]).status).toBe(
      'compared'
    );
    expect(read({ followupSignature: stamp }, [baseline, shift('f', 3)]).limits.join(' ')).toContain(
      'changed since linking'
    );
  });
});
