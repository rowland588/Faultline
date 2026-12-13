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
