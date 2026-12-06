/* A maker label stays only while the packs-a-minute figure is still that rate. */
import { describe, expect, it } from 'vitest';
import type { Workspace } from '../../../types';
import { MAKER_RATE_LABEL } from '../../makerRate';
import { makerBasisOf, lineMoney } from '../../../colleague/makerRateFlow';
import { packsPerMinEdited, snapshotEconomics } from '../economicsRecord';

const makerKnown = {
  how: 'document' as const,
  at: 1,
  source: {
    kind: 'document' as const,
    label: 'Delta 200 specifications',
    quote: `7200 units/hr. ${MAKER_RATE_LABEL}`,
    id: 'https://maker.example/delta-200',
  },
};

function line(over: Partial<Workspace> = {}): Workspace {
  return {
    id: 'line-1', name: 'Line 2', color: '#000', createdAt: 1, updatedAt: 1,
    categories: [], subcategories: {}, assets: [], shifts: [], schemaVersion: 1,
    packsPerMin: 120,
    known: { packsPerMin: makerKnown },
    lossEngineEconomics: {
      version: 1, savedAt: 1, packsPerMin: 120, packsPerMinSource: 'maker',
      makerPageTitle: 'Delta 200 specifications', makerSourceUrl: 'https://maker.example/delta-200', makerRateId: 'm1',
    },
    ...over,
  };
}

describe('a typed rate is not still the maker’s', () => {
  it('clears the maker label when the owner edits packs a minute', () => {
    const ws = line();
    const patch = packsPerMinEdited(ws, 80);
    const next = { ...ws, ...patch };
    expect(next.packsPerMin).toBe(80);
    expect(next.known?.packsPerMin).toBeUndefined();
    expect(next.lossEngineEconomics?.packsPerMinSource).toBe('line');
    expect(next.lossEngineEconomics?.makerPageTitle).toBeUndefined();
    expect(makerBasisOf(next).rateBasis).toBeUndefined();
    expect(lineMoney(next).packsPerMin).toBe(80);
    expect(lineMoney(next).rateBasis).toBeUndefined();
  });

  it('keeps the label when the number is unchanged', () => {
    const ws = line();
    const patch = packsPerMinEdited(ws, 120);
    expect(patch.known).toBeUndefined();
    expect(patch.lossEngineEconomics).toBeUndefined();
    expect(makerBasisOf(ws).rateBasis).toBe('maker');
    expect(lineMoney(ws).packsPerMin).toBe(120);
  });

  it('stops trusting a stale maker fact when the live rate differs from the snapshot', () => {
    const ws = line({ packsPerMin: 80 });
    expect(makerBasisOf(ws).rateBasis).toBeUndefined();
    expect(lineMoney(ws).packsPerMin).toBe(80);
    expect(lineMoney(ws).rateBasis).toBeUndefined();
  });

  it('uses the snapshot rate only when the line has none of its own', () => {
    const ws = line({ packsPerMin: undefined });
    expect(lineMoney(ws).packsPerMin).toBe(120);
    expect(lineMoney(ws).rateBasis).toBe('maker');
  });
});

describe('snapshotEconomics carries the rate source', () => {
  it('keeps the maker source while the figure is still that rate', () => {
    const snap = snapshotEconomics(line());
    expect(snap.packsPerMin).toBe(120);
    expect(snap.packsPerMinSource).toBe('maker');
    expect(snap.makerPageTitle).toBe('Delta 200 specifications');
    expect(snap.makerSourceUrl).toBe('https://maker.example/delta-200');
  });

  it('marks the source as the line once the figure has changed', () => {
    const snap = snapshotEconomics(line({ packsPerMin: 80 }));
    expect(snap.packsPerMin).toBe(80);
    expect(snap.packsPerMinSource).toBe('line');
    expect(snap.makerPageTitle).toBeUndefined();
  });

  it('leaves a normal line without a maker source', () => {
    const snap = snapshotEconomics(line({
      packsPerMin: 12, crew: 4, labourRatePerHour: 20, known: undefined, lossEngineEconomics: undefined,
    }));
    expect(snap.packsPerMin).toBe(12);
    expect(snap.packsPerMinSource).toBeUndefined();
    expect(snap.makerPageTitle).toBeUndefined();
    expect(snap.assumed).toBe(false);
  });
});
