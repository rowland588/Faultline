/* HER WORLD — a fact is kept only when the words are already held. The tool's figures are refused. */
import { describe, expect, it } from 'vitest';
import { focusText } from '../conversation';
import { cardOf, judgeFills, worldNow, worldSaid, type Held } from '../world';

const note = [
  'On Line A the crisps go through.',
  'The bagger runs at about 80 bags a minute.',
  'The sealer is on the line.',
  'The bagger runs at about eighty a minute.',
  'The risk is the film is too thin.',
  'Sponsor is Priya.',
].join(' ');

const held: Held = {
  note,
  files: [{ name: 'shift-log.csv', text: 'The weigher runs at 90 packs a minute.' }],
  quoted: 'Maker handbook. The bagger is rated at 120 a minute.',
};

describe('judgeFills', () => {
  it('keeps a reported rate from the note and leaves an unrated station empty', () => {
    const j = judgeFills([
      { instrument: 'capacity', field: 'Bagger', said: 'The bagger runs at about 80 bags a minute.', source: 'note' },
      { instrument: 'capacity', field: 'Sealer', said: 'The sealer is on the line.', source: 'note' },
    ], held, 'dmaic');
    expect(j.refused).toEqual([]);
    const bagger = j.accepted.find(r => r.instrument === 'capacity' && r.name === 'Bagger');
    const sealer = j.accepted.find(r => r.instrument === 'capacity' && r.name === 'Sealer');
    expect(bagger).toMatchObject({ rate: 80, ratePer: 'min', source: 'reported', unit: 'bags', empty: false });
    expect(sealer).toMatchObject({ empty: true, name: 'Sealer' });
    if (sealer?.instrument === 'capacity') expect(sealer.rate).toBeUndefined();
  });

  it('refuses a derived figure, words that were not said, a rate with no digit, and a page rate', () => {
    const j = judgeFills([
      { instrument: 'capacity', field: 'takt', said: 'The bagger runs at about 80 bags a minute.', source: 'note' },
      { instrument: 'capacity', field: 'Wrapper', said: 'The wrapper runs at 40 a minute.', source: 'note' },
      { instrument: 'capacity', field: 'Bagger', said: 'The bagger runs at about eighty a minute.', value: '80', source: 'note' },
      { instrument: 'capacity', field: 'Bagger', said: 'The bagger is rated at 120 a minute.', source: 'page', sourceName: 'Maker handbook' },
    ], held, 'dmaic');
    expect(j.accepted).toEqual([]);
    expect(j.refused.map(r => r.why).join(' ')).toMatch(/tool works that out/);
    expect(j.refused.map(r => r.why).join(' ')).toMatch(/not in the note/);
    expect(j.refused.map(r => r.why).join(' ')).toMatch(/not in those words/);
    expect(j.refused.map(r => r.why).join(' ')).toMatch(/never silently the factory/);
  });

  it('keeps a charter sentence and a method question, and a rate that is in a file', () => {
    const j = judgeFills([
      { instrument: 'charter', field: 'sponsor', said: 'Sponsor is Priya.', source: 'note' },
      { instrument: 'method', field: 'risks', said: 'The risk is the film is too thin.', source: 'note' },
      { instrument: 'capacity', field: 'Weigher', said: 'The weigher runs at 90 packs a minute.', source: 'file', sourceName: 'shift-log.csv' },
    ], held, 'dmaic');
    expect(j.refused).toEqual([]);
    expect(j.accepted).toEqual(expect.arrayContaining([
      expect.objectContaining({ instrument: 'charter', field: 'sponsor', how: 'reported' }),
      expect.objectContaining({ instrument: 'method', field: 'risks' }),
      expect.objectContaining({ instrument: 'capacity', name: 'Weigher', rate: 90, source: 'reported', unit: 'packs' }),
    ]));
  });
});

describe('the picture', () => {
  it('says the note and the method fields together', () => {
    const said = worldSaid({
      customer: 'North Mill',
      note,
      project: {
        name: 'Bags not opening',
        method: 'DMAIC',
        tools: ['FC-034 Line capacity'],
        empty: ['The problem statement'],
        filled: [],
        capacity: 'Line capacity: Bagger 80 a minute, reported.',
      },
    });
    expect(said.startsWith('Her world')).toBe(true);
    expect(said).toContain('80 bags a minute');
    expect(said).toContain('The problem statement');
    expect(said).toContain('FC-034 Line capacity');
    expect(said).not.toContain('No method project is open.');
  });

  it('the card names every value and leaves the tool’s figures to the tool', () => {
    const j = judgeFills([
      { instrument: 'capacity', field: 'Bagger', said: 'The bagger runs at about 80 bags a minute.', source: 'note' },
    ], held, 'dmaic');
    const card = cardOf({ name: 'Bags not opening', method: 'DMAIC', line: 'Line A', product: 'crisps', existing: false, accepted: j.accepted, refused: j.refused });
    expect(card).toContain('80 a minute, reported');
    expect(card).toContain('Takt, the bottleneck and the cost a pack stay the tool');
    expect(focusText([], { world: 'Her world\nOpen note: the bagger' })).toContain('Her world');
  });
});

it('keeps the open note and files without reading factory data for unassigned chat', async () => {
  const input = { note: 'Check the handover', files: ['Ovens.xlsx'] };
  expect(await worldNow(input)).toBe(worldSaid(input));
  expect(await worldNow({})).toBe(worldSaid({}));
});
