import { describe, expect, it } from 'vitest';
import {
  observationHtml,
  paperObservationPdf,
  readObservationSheet,
  requestedObservationSheet,
} from '../observationSheet';

describe('an observation sheet from a floor question', () => {
  it('makes the requested line sheet without mistaking a question about data for a request to create one', () => {
    const s = requestedObservationSheet(
      'make me a waste for line x want to track the correlation between speed and waste',
    );
    expect(requestedObservationSheet('Make a sheet for Line Cellox B to track speed and waste')?.line).toBe(
      'Line Cellox B',
    );
    const plotted = requestedObservationSheet('Luna make me a documnet to measure speed and waste correlation');
    expect(plotted?.massWaste).toBe(true);
    expect(requestedObservationSheet('Make a document to measure speed and waste using the uploaded workbook')).toBeUndefined();
    expect(plotted && observationHtml(plotted)).toContain('one point per matched window');
    expect(s).toMatchObject({ line: 'Line X', massWaste: true });
    expect(
      requestedObservationSheet('What is the correlation between speed and waste on Line X?'),
    ).toBeUndefined();
    expect(requestedObservationSheet('Should we make a paper sheet to track speed and waste?')).toBeUndefined();
    expect(requestedObservationSheet('Do not make a sheet to track speed and waste')).toBeUndefined();
    expect(
      requestedObservationSheet(
        'Please print a recording sheet to compare temperature with seal strength on Line B',
      ),
    ).toMatchObject({ line: 'Line B', factor: 'temperature', response: 'seal strength', massWaste: false });
  });
  it('preserves the exact specification and eight blank rows through export', async () => {
    const s = { line: 'Line A & B', factor: "Film's <width>", response: 'seal strength', massWaste: false };
    const html = observationHtml(s);
    expect(readObservationSheet(html)).toEqual(s);
    expect(html).toContain('&lt;width&gt;');
    expect(html.match(/<tr>/g)).toHaveLength(9);
    expect(readObservationSheet('<p>ordinary artifact</p>')).toBeUndefined();
    const blob = await paperObservationPdf(s);
    expect(blob.type).toBe('application/pdf');
    expect(blob.size).toBeGreaterThan(1000);
  });
});
