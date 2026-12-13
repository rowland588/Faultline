import { expect, it } from 'vitest';
import { makeEdition, selectEdition } from '../../lib/data/mediaEdition';
import type { ConvReport } from '../../lib/data/outputs';
import { creationPlan } from '../creationPlan';

const original: ConvReport = {
  id: 'Da', version: 3, form: 'report', purpose: 'instruction', title: 'Packing — work instruction',
  at: 1, updated: 2, savedOperations: ['previous'], sent: [{ to: 'example@example.invalid', subject: 'Draft', at: 2 }],
  sections: [{ id: 'Sa', kind: 'process', heading: 'Packing', text: '1. Check the seal (p.2)\n2. Record any gaps (p.3)' }],
};
const other = { ...original, id: 'Db', title: 'Intake' };
let n = 0;
const next = () => String(++n);
const request = { id: original.id, version: original.version, kind: 'briefing' } as const;

it('takes the subject and format from the request without capturing new commissions or an explicit replacement', () => {
  for (const words of ['Slides', 'and slides', 'Luna, please make it a presentation.', 'Turn that document into slides']) {
    expect(creationPlan(words).edition).toMatchObject({ kind: 'presentation' });
  }
  expect(creationPlan('Can you make a team briefing from the work instruction?').edition)
    .toMatchObject({ kind: 'briefing', from: 'instruction' });
  expect(creationPlan('Turn this briefing into slides').edition).toMatchObject({ kind: 'presentation', from: 'briefing' });
  for (const words of ['Make it a presentation instead', 'Turn the uploaded file into slides', 'Make a presentation about bottlenecks',
    'What would a team briefing look like?', 'Make slides from Missing.pdf']) {
    expect(creationPlan(words).edition).toBeUndefined();
  }
});

it('uses an explicit earlier reply and refuses stale, ambiguous or missing selections', () => {
  const intent = { kind: 'briefing', from: 'instruction' } as const;
  const all = [original, other];
  expect(selectEdition(all, intent, ['Da@3'])).toEqual(request);
  for (const selection of [undefined, [], ['Da@2'], ['Da@3', 'Db@3'], ['unavailable']]) {
    expect(selectEdition(all, intent, selection)).toHaveProperty('why');
  }
  expect(makeEdition([other], request, 6, next)).toHaveProperty('why');
  expect(makeEdition([{ ...original, version: 4 }], request, 6, next)).toHaveProperty('why');
});

it('keeps a single independent child per revision, without inheriting a send or a pending operation', () => {
  const result = makeEdition([original], request, 6, next);
  if (!('reports' in result) || !result.reports) throw Error('No briefing');
  const { report, reports } = result;
  expect(report.title).toBe('Packing — team briefing');
  expect(report.sections[0].text).toBe(original.sections[0].text);
  expect(report.sections[report.sections.length - 1]?.text).toMatch(/show the check/);
  expect(report.sent).toBeUndefined();
  expect(report.savedOperations).toBeUndefined();
  expect(report.derivedFrom).toMatchObject({ id: 'Da', version: 3 });
  expect(makeEdition(reports, request, 7, next)).toEqual({ report });
  expect(makeEdition(reports, { ...request, id: report.id, version: 1 }, 7, next)).toEqual({ report });
  const revised = { ...original, version: 4 };
  const another = makeEdition([revised, report], { ...request, version: 4 }, 8, next);
  expect(another).toHaveProperty('reports.length', 3);
  expect(original.sections).toHaveLength(1);
});

it('preserves analysis links, distinguishes the team discussion from evidence and blocks unsupported figures', () => {
  const report: ConvReport = { ...original, purpose: undefined, sections: [
    { id: 'S1', heading: 'Yield', kind: 'finding', evidence: ['R1'], text: 'Yield fell.' },
    { id: 'S2', heading: 'Yield by day', kind: 'chart', chartId: 'C1' },
  ] };
  const result = makeEdition([report], request, 10, next);
  if (!('report' in result)) throw Error(result.why);
  expect(result.report.sections[0].evidence).toEqual(['R1']);
  expect(result.report.sections[1].chartId).toBe('C1');
  expect(result.report.sections[2].heading).toMatch(/next step/);
  report.sections[0].unbacked = ['45%'];
  expect(makeEdition([report], request, 11, next)).toHaveProperty('why');
});
