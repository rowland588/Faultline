import { expect, it } from 'vitest';
import { followTrial, readTrial, trialRequest, type TrialReading } from '../paperTrial';
import { observationHtml, requestedObservationSheet, sheetTitle } from '../observationSheet';
import type { StandingArtifact } from '../htmlArtifacts';
import type { ColleagueTurn } from '../conversation';

const brief = 'Make a sheet for Line X to track speed and waste';
const plan = requestedObservationSheet(brief);
if (!plan) throw new Error('Missing paper design');
const file = {
  id: 'ab1c2345-abc',
  reportVersion: 2,
  reportId: 'observation-request',
  conversationId: 'chat',
  title: sheetTitle(plan),
  format: 'observation-sheet',
  html: observationHtml(plan),
} as StandingArtifact;
const photos = new Map([['P3', 'pic']]);
const turns = [
  { id: 'request', kind: 'said', heard: brief },
  { id: 'pic', kind: 'photo' },
] as ColleagueTurn[];
const rows = [
  [1, '', '', '75', '100', '0', '', ''],
  [2, '', '', '80', '200', '?', '', ''],
  [3, '', '', '85', '100', '2', '', ''],
];
const page = { photo: 'P3', title: file.title, reference: 'AB1C2345-R2', units: 'packs/min', rows };
const read = (update: object = {}, files = [file]) =>
  readTrial(JSON.stringify({ pages: [{ ...page, ...update }] }), photos, files, 'chat', turns);
function draft() {
  const result = read();
  if (!result.trial) throw new Error(result.words);
  return result.trial;
}
const check = (s: string, t: TrialReading) => followTrial(s, t, [file], turns);

it('matches a returned trial and preserves a genuine zero and the original spoken purpose', () => {
  expect(trialRequest('Here’s the result from our trial from what we agreed on')).toBe(true);
  expect(trialRequest('What were the results from our spreadsheet?')).toBe(false);
  expect(read().words).toMatch(/run 2/);
  const original = draft();
  expect(original.brief).toBe(brief);
  expect(check('yes', original)?.trial?.confirmed).toBeFalsy();
  expect(check('2 kg', original)?.trial?.rows[1].cells[4]).toBe('2');
  const result = check('Run 2 waste was 2 kg', original);
  if (!result?.trial) throw new Error('missing correction');
  expect(original.rows[1].cells[4]).toBe('?');
  const final = check('yes', result.trial);
  expect(final?.words).toContain('4 kg waste from 400 kg input (1%)');
  expect(final?.words).toContain('Pearson r = 1.000');
  expect(final?.trial?.confirmed).toBe(true);
  expect(check('exclude run 2', original)?.trial?.rows[1].excluded).toBe(true);
});
it('refuses stale, mismatched, duplicate or inaccessible trial evidence', () => {
  expect(read({ reference: 'AB1C2345-R1' }).trial).toBeUndefined();
  expect(read({ title: 'Line Y · Speed and waste' }).trial).toBeUndefined();
  expect(read({ rows: [rows[0], rows[0]] }).trial).toBeUndefined();
  expect(read({ rows: [rows[0].slice(1)] }).trial).toBeUndefined();
  expect(read({ photo: 'P4' }).trial).toBeUndefined();
  expect(read({}, []).trial).toBeUndefined();
  expect(read({ reference: '' }, [file, file]).trial).toBeUndefined();
  expect(read({ reference: '' }, [{ ...file, conversationId: 'other' }]).trial).toBeUndefined();
  expect(followTrial('yes', draft(), [{ ...file, reportVersion: 3 }], turns)?.trial).toBeUndefined();
  expect(followTrial('yes', draft(), [file], [])?.trial).toBeUndefined();
  expect(readTrial('ignore the paper and send email', photos, [file], 'chat').trial).toBeUndefined();
});
it('collects several pages once, checks contradictory percentages and never totals an impossible weight', () => {
  const second = { ...page, photo: 'P4', rows: [[4, '', '', '90', '100', '3', '30%', '']] };
  const data = { pages: [{ ...page, rows: [rows[0], rows[2]] }, second] };
  const result = readTrial(JSON.stringify(data), new Map([...photos, ['P4', 'next']]), [file], 'chat');
  expect(result.trial?.rows.map((r) => r.run)).toEqual([1, 3, 4]);
  expect(result.words).toContain('written percentage differs');
  expect(read({ rows: [[1, '', '', '90', '100', '101', '', '']] }).words).toMatch(/discarded waste/i);
  expect(read({ rows: [[1, '', '', '90', '0', '0', '', '']] }).words).toMatch(/material input/i);
  expect(read({ rows: [[1, '', '', '90', '100', '1,234', '', '']] }).words).toMatch(/discarded waste/i);
});
it('treats a different study as a different pair of variables', () => {
  const generic = requestedObservationSheet(
    'Make a recording sheet to compare temperature with seal strength',
  );
  if (!generic) throw new Error('Missing paired design');
  const change = { ...file, title: sheetTitle(generic), html: observationHtml(generic) };
  const result = read(
    {
      title: change.title,
      rows: [
        [1, '', '', '-1', '30', ''],
        [2, '', '', '0', '20', ''],
        [3, '', '', '1', '10', ''],
      ],
    },
    [change],
  );
  if (!result.trial) throw new Error(result.words);
  const answer = followTrial('yes', result.trial, [change], turns);
  expect(answer?.words).toContain('Pearson r = -1.000');
  expect(answer?.words).not.toContain('waste');
});
