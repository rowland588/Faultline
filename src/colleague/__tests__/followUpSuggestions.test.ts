import { describe, expect, it } from 'vitest';
import { followUpSuggestions } from '../followUpSuggestions';

describe('followUpSuggestions', () => {
  it('keeps gateway suggestions when present', () => {
    expect(followUpSuggestions(new Set(['list_problems']), ['Which is oldest?'])).toEqual(['Which is oldest?']);
  });

  it('offers read follow-ups from steps that ran', () => {
    const s = followUpSuggestions(new Set(['list_problems']), []);
    expect(s[0]).toMatch(/worst/i);
    expect(s.length).toBeLessThanOrEqual(3);
  });

  it('never duplicates suggestions', () => {
    const s = followUpSuggestions(new Set(['line_state', 'list_problems']), []);
    expect(new Set(s.map(x => x.toLowerCase())).size).toBe(s.length);
  });

  it('after a chat upload or an SOP from it, offers SOP / work instruction / slides — never a hunt for a button', () => {
    expect(followUpSuggestions(new Set(['factory_source']), [])).toEqual(['Make this an SOP', 'Work instruction', 'Training']);
    expect(followUpSuggestions(new Set(['make_procedure_from_source']), [])).toEqual(['Make this an SOP', 'Slides', 'HTML']);
    expect(followUpSuggestions(new Set(['document_look']), [])).toEqual(['A report', 'A table', 'Make this an SOP']);
  });
});

it('leaves a greeting free of generic next steps, including the old fallback', () => {
  expect(followUpSuggestions(new Set(), [])).toEqual([]);
  expect(followUpSuggestions(new Set(), ['What should we do next?', 'Put that in a report', 'Show me a graph'])).toEqual([]);
});
