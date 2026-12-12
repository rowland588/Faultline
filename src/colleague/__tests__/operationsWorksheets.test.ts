import { expect, it } from 'vitest';
import { libraryDocument, writingRequest } from '../knowledgeDocuments';

it.each(['shift handover', 'daily performance review', 'bottleneck observation', 'improvement trial', 'changeover observation', 'customer visit', 'KPI definition', 'action effectiveness review'])('builds the blank %s worksheet through the writing request path', topic => {
  const request = writingRequest('Luna, make me a blank ' + topic + ' worksheet and then save it as HTML');
  expect(request?.html).toBe(true);
  const draft = request && libraryDocument(request);
  expect(draft?.sections.map(s => s.heading)).toEqual(['Decision', 'Record your observations', 'Before you finish']);
  expect(draft?.sections[1].text).toContain('________');
});
it.each(['Write a shift handover worksheet for yesterday on Line 2', 'Make me a presentation on shift handover'])('preserves a tailored brief: %s', words => {
  const request = writingRequest(words);
  expect(request && libraryDocument(request)).toBeUndefined();
});

it('understands the format before the topic', () => {
  const request = writingRequest('Give me a blank worksheet for shift handover');
  expect(request && libraryDocument(request)?.title).toBe('Shift handover worksheet');
});

it('makes the requested five-asset capacity document, and preserves custom briefs for the writer', () => {
  const words = 'Make me a document to go and study line capacity across a line that has 5 assets';
  const request = writingRequest(words);
  if (!request) throw new Error(words);
  const draft = libraryDocument(request);
  expect(draft?.title).toContain('5 assets');
  expect(draft?.sections[1].text?.match(/\| \d+ ______/g)).toHaveLength(5);
  const custom = writingRequest(words + ' with a page of interview questions');
  expect(custom && libraryDocument(custom)).toBeUndefined();
  expect(writingRequest('Write a supplier letter about returning damaged totes')?.kind).toBe('letter');
});
