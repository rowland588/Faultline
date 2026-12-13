import { describe, it, expect } from 'vitest';
import type { ColleagueDraft } from '../../capabilities/types';
import { unfinishedStudy } from '../studyDelivery';
import { requestedObservationSheet } from '../observationSheet';
import { studyPlots, illustration } from '../speedPlots';
import type { ColleagueTurn } from '../conversation';

const draft: ColleagueDraft = {
  id: 'blank',
  title: 'Unit 2 speed and waste',
  values: {},
  at: 10,
  key: 'custom',
  kind: 'custom',
  scope: {},
  status: 'draft',
};
const offer: ColleagueTurn = {
  kind: 'reply',
  id: 'r',
  at: 1,
  text: "I'll check the speed-and-waste sheet, then put it up as the document for you to confirm.",
};

describe('delivery of an actual floor study', () => {
  it('understands a plain brief and a purpose supplied after a place-only request', () => {
    for (const ask of [
      'Make a document for Unit Two. I want to track the correlation between speed and waste.',
      'I wanted to make a speed-and-waste sheet for Unit Two.',
      'Make me a printable document for Unit Two for speed and waste.',
    ]) {
      expect(requestedObservationSheet(ask)).toMatchObject({ line: 'Unit Two', massWaste: true });
    }
    for (const ask of [
      'What did speed and waste show?',
      'Make a document for Unit 2 explaining the results of our speed and waste study',
      'Make a speed-and-waste training document',
      'Make a speed-and-waste sheet using the uploaded workbook',
    ]) {
      expect(requestedObservationSheet(ask)).toBeUndefined();
    }
  });
  it('uses an unfinished draft only for an explicit delivery request or approval of a recent offer', () => {
    for (const words of ['okay', 'yeah', 'yes please', 'Make the document', 'Put it up']) {
      expect(unfinishedStudy(words, [offer], [draft])).toMatchObject({ line: 'Unit 2', massWaste: true });
    }
    expect(unfinishedStudy('Yes', [], [draft])).toBeUndefined();
    expect(
      unfinishedStudy('yes', [{ ...offer, text: 'Shall I send the document?' }], [draft]),
    ).toBeUndefined();
    expect(unfinishedStudy('do not make it', [offer], [draft])).toBeUndefined();
    expect(
      unfinishedStudy('yes', [offer], [draft, { ...draft, id: 'other', title: 'Unit 3 speed and waste' }]),
    ).toEqual('choose');
    expect(unfinishedStudy('yes', [offer], [{ ...draft, status: 'made' }])).toBeUndefined();
    expect(unfinishedStudy('yes', [{ ...offer, artifactId: 'done' }], [draft])).toBeUndefined();
  });
  it('keeps the collection delay on a common time scale and pairs the same material in the scatter', () => {
    const [speed, waste, paired] = studyPlots(illustration);
    expect(speed.xLabels).toEqual(waste.xLabels);
    expect(speed.values[4]).toEqual([530, 155]);
    expect(waste.values[4]).toEqual([535, 3.2]);
    expect(paired.values[4]).toEqual([155, 3.2]);
    expect(
      studyPlots([{ at: 550, seen: 550, speed: 0, waste: 0, input: 240 }])
        .flatMap((s) => s.points.flat())
        .every(Number.isFinite),
    ).toBe(true);
  });
});

it('never uses a generic draft as permission to drop a previously supplied detail or change site', () => {
  const last:ColleagueTurn = { id:'prior', at:0, kind:'typed', text:'Make a sheet for Unit 2 to compare speed and waste. Record bread waste and dough waste in lb. Initial setpoint 1000.' };
  expect(unfinishedStudy('yes',[last,offer],[draft])).toMatchObject({wasteStudy:{unit:'lb', start:1000}});
  expect(unfinishedStudy('yes',[last,offer],[{...draft,title:'Unit 3 speed and waste'}])).toBe('choose');
  expect(unfinishedStudy('yes',[{...last,text:last.text+' Record trim waste in kg.'},offer],[draft])).toBeUndefined();
});
