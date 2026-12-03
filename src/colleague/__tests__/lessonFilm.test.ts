import { describe, expect, it } from 'vitest';
import { exampleShift, filmHtml, filmPlan, filmRequest } from '../lessonFilm';
import { findLibraryFilm } from '../filmLibrary';

describe('a film from an ask', () => {
  it('hears a film ask and ignores a film jam', () => {
    expect(filmRequest('Luna, make me an educational video on OEE')?.subject).toBe('OEE');
    expect(filmRequest('Make an animation about 5S')?.subject).toBe('5S');
    expect(filmRequest('Animate this')?.ofThis).toBe(true);
    expect(filmRequest('Make a film of this')?.ofThis).toBe(true);
    expect(filmRequest('The film jammed on the wrapper')).toBeUndefined();
  });

  it('puts the loss engine’s figures in the OEE film only', () => {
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
    const oee = filmPlan({ subject: 'OEE', ofThis: false });
    expect(oee?.scenes.some(scene => scene.figure === '71.8%')).toBe(true);
    const lesson = filmPlan({ subject: '5S', ofThis: false });
    expect(lesson?.title).toMatch(/5S/i);
    expect(lesson?.scenes.some(scene => /71\.8%/.test(scene.figure))).toBe(false);
    expect(lesson?.scenes[0]?.say).toMatch(/not your line/i);
    expect(filmPlan({ subject: 'underwater basket weaving', ofThis: false })).toBeUndefined();
    expect(findLibraryFilm('sensors')?.title).toMatch(/Sensors/);
    expect(findLibraryFilm('downtime')?.title).toBe('Downtime Data Story');
    expect(findLibraryFilm('5S')).toBeUndefined();
  });
});
