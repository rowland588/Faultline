import { describe, expect, it } from 'vitest';
import { exampleShift, filmHtml, filmRequest } from '../lessonFilm';

describe('a film from an ask', () => {
  it('hears a film ask and ignores a film jam', () => {
    expect(filmRequest('Luna, make me an educational video on OEE')?.subject).toBe('OEE');
    expect(filmRequest('Make a film of this')?.ofThis).toBe(true);
    expect(filmRequest('The film jammed on the wrapper')).toBeUndefined();
  });

  it('puts the loss engine’s figures in the picture and the caption', () => {
    const report = exampleShift();
    const html = filmHtml('Teaching film · an example shift', [{
      kicker: 'One figure', title: 'OEE', figure: `${Math.round(report.oee * 1000) / 10}%`,
      body: `${report.availableMinutes} minutes available`, say: `OEE of ${Math.round(report.oee * 1000) / 10} percent from ${report.availableMinutes} minutes.`,
    }]);
    expect(report.availableMinutes).toBe(390);
    expect(report.shortPacks).toBe(5500);
    expect(html).toContain('71.8%');
    expect(html).toContain('390 minutes available');
    expect(html).toContain('OEE of 71.8 percent from 390 minutes.');
    expect(html).not.toContain('<script>alert');
  });
});
