import { describe, expect, it } from 'vitest';
import { GALLERY_TOOLS } from '../counts';
import { entryById } from '..';
import { norm, searchTools } from '../toolSearch';

const tools = GALLERY_TOOLS.map(t => ({ key: t.key, label: t.label, name: entryById(t.id)?.name }));
const find = (q: string) => searchTools(q, tools);

describe('finding a tool by the words people use', () => {
  it('reads numbers and plurals the same', () => {
    expect(norm('5 Whys')).toBe('five why');
    expect(norm('five whys')).toBe('five why');
    expect(norm('A3')).toBe('a three');
    expect(norm('8D')).toBe('eight d');
  });
  it('finds five whys and the fishbone in 6M', () => {
    for (const q of ['5 whys', 'five why', '5 why', 'fishbone', 'Ishikawa', 'fishbon', 'cause and effect', 'root cause']) {
      const r = find(q);
      expect(r.tools[0], q).toBe('sixm');
      expect(r.notes.sixm, q).toBeTruthy();
    }
  });
  it('finds Pareto, OEE, SPC and SMED', () => {
    expect(find('pareto').tools).toContain('losses');
    expect(find('paretto').tools).toContain('losses');
    expect(find('OEE').tools).toContain('losses');
    expect(find('spc').tools).toContain('chart');
    expect(find('smed').tools).toContain('changeover');
    expect(find('changeover').tools[0]).toBe('changeover');
  });
  it('offers the methods as projects', () => {
    expect(find('PDCA').methods.map(m => m.key)).toEqual(['pdca']);
    expect(find('dmaic').methods.map(m => m.key)).toEqual(['dmaic']);
    expect(find('A3').methods.map(m => m.key)).toEqual(['a3']);
    expect(find('8D').methods.map(m => m.key)).toContain('eight-d');
    expect(find('kaizen').methods.map(m => m.key)).toEqual(['kaizen-event']);
  });
  it('still finds a tool by its own name', () => {
    expect(find('capability').tools[0]).toBe('capability');
    expect(find('reliability').tools[0]).toBe('reliability');
  });
  it('says a known name with no tool yet, and nothing for nonsense', () => {
    expect(find('poka yoke').missing).toMatch(/Poka-yoke/);
    const none = find('zzqx');
    expect(none.tools).toEqual([]);
    expect(none.methods).toEqual([]);
    expect(none.missing).toBeUndefined();
  });
});
