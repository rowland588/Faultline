import {effectText} from '../../colleague/walkEffect';
import { describe, expect, it } from 'vitest';
import { earlierOutcomes, outcomePattern, outcomeScope, outcomeReviewId, measureActionOutcome, outcomeSignature, type OutcomePlan } from '../actionOutcome';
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

describe('keeping the reviewed shift when a source changes', () => {
  for (const metric of ['loss_rate','oee','good_rate'] as const) {
    it('replays the saved '+metric+' inputs and withholds the change claim',()=>{
      const first=read({metric});
      const changed=shift('f',8);
      const x=changed.facts.recoveryLoss!.input;
      x.sigmaMinutes=450;
      x.economics.ratePerMin=60;
      x.goodPacks=2500;
      x.structure={breaksMinutes:5};
      const linked={...plan,metric,followupFile:'issued.csv',followupSignature:outcomeSignature(after,{...plan,metric})};
      const result=read(linked,[baseline,changed]);
      expect(result).toMatchObject({sourceChanged:true,status:'limited',followup:{
        original:true,source:'issued.csv',scheduledMinutes:400,value:first.followup?.value
      }});
      expect(result.delta).toBeUndefined();
      for (const other of [{...changed,deletedAt:100},{...changed,projectId:'other'},{...changed,workspaceId:'elsewhere'}]){
        const hidden=read(linked,[baseline,other]);
        expect(hidden.status).toBe('missing');
        expect(JSON.stringify(hidden)).not.toContain('issued.csv');
      }
    });
  }
  it('preserves the original baseline including a measured zero and rejects unreadable signatures',()=>{
    const linked=outcomeSignature(shift('b',0),plan);
    expect(read({baselineSignature:linked})).toMatchObject({baseline:{original:true,value:0},status:'limited'});
    for(const signature of ['invalid','[400,[]]','[1,[-2]]','[400,[null]]']){
      expect(read({followupSignature:signature}).followup).toBeUndefined();
    }
  });
});

it('walk readback gives both readings and withholds an unsupported difference',()=>{
  const text=effectText(read());
  expect(text).toContain('6.00');
  expect(text).toContain('2.10');
  expect(text).toContain('cannot establish cause');
  expect(effectText(read({},[baseline]))).not.toContain('fell by');
});

describe('evidence across shifts', () => {
  const task = { ...action, what: 'Check setup', where: '', why: '', who: 'Sam', when: '',
    state: 'done' as const, createdAt: 1, updatedAt: 1 };
  const scope = outcomeScope(task.id);
  const note = (p: OutcomePlan, id = outcomeReviewId(task.id, p)) => ({
    id, testId: scope, projectId: 'p', kind: 'note' as const, what: task.what,
    note: JSON.stringify(p), sort: 1, createdAt: 1, updatedAt: 1,
  });
  it('spots a worse bakery run despite fewer minutes and excludes a different change, mix, project and duplicate', () => {
    const current = { ...plan, baselineProduct: 'Rolls', followupProduct: 'Rolls' };
    const prior = { ...current, followupId: 'short', followupDate: '2025-02-05' };
    const short = shift('short', 30);
    short.facts.recoveryLoss!.input.sigmaMinutes = 200;
    const studies = [baseline, after, short, shift('another', 15), shift('loaves', 10)];
    const notes = [note(current, scope), note(current), note(prior), note(prior),
      note(prior, outcomeReviewId(task.id,prior) + ':prior:1'),
      note({ ...prior, followupId: 'another', appliedOn: '2025-02-02' }),
      note({ ...prior, followupId: 'loaves', baselineProduct: 'Loaves', followupProduct: 'Loaves' }),
      { ...note({ ...prior, followupId: 'another' }), projectId: 'other' }];
    const history = earlierOutcomes(task, notes, studies, 'line');
    const pattern = outcomePattern('loss_rate', read(current), history);
    expect(pattern).toMatchObject({ verdict: 'mixed', count: 2, improved: 1, withheld: 0 });
    expect(pattern?.summary).toContain('No gain on 2025-02-05 (9.00 min/scheduled h)');
    expect(outcomePattern('loss_rate', read(current), earlierOutcomes(task, notes, [baseline, after], 'line'))?.verdict).toBe('review');
  });

  it('counts higher good output per available minute, separating same-day evidence and missing shifts', () => {
    const metric = 'good_rate' as const;
    const extra = shift('extra', 30);
    extra.facts.recoveryLoss!.input.goodPacks = 1100;
    const improved = shift('f', 14);
    const studies = [baseline, improved, extra];
    const first = { ...plan, metric, followupId: 'extra' };
    const follow = { ...plan, metric };
    improved.facts.recoveryLoss!.input.goodPacks = 1150;
    const current = read(follow, studies);
    const tally = (patch: Partial<OutcomePlan>) => outcomePattern(metric, current,
      earlierOutcomes(task, [note(follow, scope), note({ ...first, ...patch })], studies));
    expect(tally({})).toMatchObject({ verdict: 'one-day', improved: 2, dates: 1 });
    expect(tally({ followupDate: '2025-02-06' })).toMatchObject({ verdict: 'repeated', improved: 2, dates: 2 });
    expect(tally({ followupId: 'unavailable' })).toMatchObject({ verdict: 'review', count: 1, withheld: 1 });
    expect(tally({ followupProduct: 'Jars' })).toMatchObject({ verdict: 'review', count: 1, withheld: 1 });
    expect(tally({ metric: 'loss_rate' })).toBeUndefined();
  });
});
