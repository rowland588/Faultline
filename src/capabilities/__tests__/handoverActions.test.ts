import { describe, expect, it } from 'vitest';
import { handoverActions } from '../reads';
import type { ProjectAction } from '../../lib/projectActions';

const row = (key: string, due: string | undefined, late = false): ProjectAction => ({
  key, kind: 'Action', what: key, who: 'Priya', late, soon: false, ...(due ? { due } : {}),
});

describe('open actions said back', () => {
  it('says an undated action ahead of a far date, and counts the rest', () => {
    const rows = [
      row('dated-far', '2099-01-01'),
      row('undated', undefined),
      row('late', '2020-01-01', true),
      ...Array.from({ length: 12 }, (_, i) => row(`more-${i}`, `2026-06-${String(i + 1).padStart(2, '0')}`)),
    ];
    const few = handoverActions([
      row('dated-far', '2099-01-01'),
      row('undated', undefined),
      row('late', '2020-01-01', true),
    ]);
    expect(few.words.indexOf('late —')).toBeLessThan(few.words.indexOf('undated —'));
    expect(few.words.indexOf('undated —')).toBeLessThan(few.words.indexOf('dated-far —'));
    const said = handoverActions(rows);
    expect(said.words.startsWith('15 open actions.')).toBe(true);
    expect(said.words.indexOf('late —')).toBeLessThan(said.words.indexOf('undated —'));
    expect(said.words).not.toContain('dated-far');
    expect(said.words).toMatch(/And 3 more\.$/);
    expect(said.words).not.toMatch(/First three/);
  });
});
