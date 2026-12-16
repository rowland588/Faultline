import { expect, it } from 'vitest';
import { documentDesign, fitDocumentSections } from '../documentDesign';
import { writingRequest } from '../knowledgeDocuments';
import {
  observationHtml,
  readObservationSheet,
  requestedObservationSheet,
  studyChange,
} from '../observationSheet';

it('chooses a prospective investigation, a comparison and a reader-facing letter for different jobs', () => {
  const words = 'Make me something to investigate why waste increases throughout the shift';
  expect(writingRequest(words)?.kind).toBe('field study');
  const study = requestedObservationSheet(words);
  expect(study?.shiftTrend).toBe(true);
  expect(study && readObservationSheet(observationHtml(study))).toEqual(study);
  expect(requestedObservationSheet('Explain why waste increased throughout the shift')).toBeUndefined();
  expect(
    requestedObservationSheet('Make a document using the uploaded file to measure waste over the shift'),
  ).toBeUndefined();
  expect(documentDesign('Compare seal temperature with strength', 'worksheet').purpose).toBe('compare');
  expect(documentDesign('Compare quotes for the investment', 'business case').purpose).toBe('decide');
  expect(documentDesign('Write a letter on downtime', 'letter').purpose).toBe('communicate');
  expect(
    studyChange('Add temperature, move the graphs to a separate page and give me room for 20 observations'),
  ).toMatchObject({ field: 'temperature', rows: 20, separate: true });
  expect(studyChange('Would it be useful to add temperature?')).toBeUndefined();
  expect(studyChange('Add an action for Kelly')).toBeUndefined();
});

it('prevents a prose-only recording form, sizes the actual table and preserves unrelated content', () => {
  const words = 'Make a coating thickness recording sheet with 12 rows';
  const text = 'Record each thickness at the same point on the panel.';
  expect(fitDocumentSections(words, 'recording sheet', [{ text }]).gap).toContain('writable');
  const result = fitDocumentSections(words, 'recording sheet', [
    { text },
    { text: '| Part | Microns |\n| --- | --- |\n| | |' },
  ]);
  expect(result.gap).toBe('');
  expect(result.sections[1].text?.split('\n')).toHaveLength(14);
  expect(result.sections[0].text).toBe(text);
});

it.each([
  ['Make me a document to study line capacity across a line that has five assets.', 'document', 'asset'],
  ['Write a work instruction for a product changeover.', 'work instruction', 'steps'],
  ['Write a shift briefing for tonight.', 'briefing', 'priority'],
  ['Write a document to investigate a production bottleneck.', 'document', 'evidence'],
])('rejects a placeholder and guides its repair for %s', (words,kind,missing) => {
  expect(fitDocumentSections(words, kind, [{text:'Discuss this with the team.'}]).gap).toContain(missing);
  expect(documentDesign(words,kind).prompt).toContain(missing);
});

it('retains a useful concise draft and spots an instruction without a failure response', () => {
  const steps = '1. Match the product label against the approved job card.\n2. Check the printed code is identical.';
  const fit = (text:string) => fitDocumentSections('Write a changeover work instruction','work instruction',[{ text }]).gap;
  expect(fit(steps)).toContain('fails');
  expect(fit(steps + ' If different, hold the pack for review.')).toBe('');
  expect(fitDocumentSections('Write a shift briefing','briefing',[{text:'Priority for the shift is the coding change. Lead to check the first pack.'}]).gap).toBe('');
});

import {readWording,writingPrompt} from '../../ui/fieldWriting';

it('checks an isolated writing suggestion before the author can accept it',()=>{
  const source='We suspect the 12 kg loss was not recorded.';
  const prompt=writingPrompt('Finding',source,'Simplify.',300);
  expect(JSON.parse(prompt.split('\n').pop() ?? '')).toEqual({field:'Finding',original:source,instruction:'Simplify.'});
  const check=(draft:string)=>readWording(JSON.stringify({draft}),source,300,'Simplify.');
  expect(check('The 12 kg loss may not be in the log.')).toMatch(/may not/);
  for(const text of ['It may not be 12 g.','It might not be 11 kg.','The loss was 12 kg.',
    'We suspect 12 kg was recorded.','It was not 12 kg.','',source.repeat(20)])expect(()=>check(text)).toThrow();
  expect(()=>readWording('{"draft":"Bread 5 kg and dough 7 kg."}','Bread 7 kg and dough 5 kg.',300,'')).toThrow();
  expect(()=>readWording('I made it.',source,300,'')).toThrow();
  expect(()=>readWording('{"draft":"Check 9 batches."}','',300,'Check 3 batches')).toThrow();
  expect(readWording('{"draft":"Check 3 batches."}','',300,'Check 3 batches')).toBe('Check 3 batches.');
});

it('keeps an invitation distinct from the uncertainty in a finding',()=>{
  const ask='could we maybe get the next check agreed';
  expect(readWording('{"draft":"Can we agree the next check?"}',ask,300,'')).toBe('Can we agree the next check?');
  expect(()=>readWording('{"draft":"Could we confirm the die failed?"}','Could we check if the die may have failed?',300,'')).toThrow();
  expect(()=>readWording('{"draft":"The die failed."}','The die could have failed.',300,'')).toThrow();
});
