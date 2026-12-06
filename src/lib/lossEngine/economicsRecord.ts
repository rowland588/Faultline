import type { Workspace } from '../../types';
import type { LineEconomics } from './types';
import { economicsFromWorkspace } from './runLossEngine';
import { poundsToPence } from './money';
import { MAKER_RATE_LABEL } from '../makerRate';

/** Versioned line economics on the workspace — syncs as jsonb when cloud column lands (Phase 1b). */
export interface LossEngineEconomicsRecord {
  version: number;
  savedAt: number;
  crew?: number;
  labourRatePerHour?: number;
  labourBurden?: number;
  packsPerMin?: number;
  marginPerPack?: number;
  scrapPerReject?: number;
  labourPerHourPence?: number;
  assumed?: boolean;
  packsPerMinSource?: 'maker' | 'line';
  makerPageTitle?: string;
  makerSourceUrl?: string;
  makerRateId?: string;
}

export function economicsStatus(ws: Pick<Workspace, 'crew' | 'labourRatePerHour' | 'packsPerMin' | 'marginPerPack' | 'materialsPerPack' | 'lossEngineEconomics'>): { word: 'g' | 'a' | 'n'; says: string; complete: boolean } {
  const miss: string[] = [];
  if (!ws.crew || !ws.labourRatePerHour) miss.push('crew and wage');
  if (!ws.packsPerMin) miss.push('rated speed (packs a minute)');
  if (ws.marginPerPack === undefined) miss.push('margin a pack');
  if (miss.length) return { word: 'a', says: `Not ready — give ${miss.join(', ')} on Line economics.`, complete: false };
  const assumed = ws.lossEngineEconomics?.assumed;
  return {
    word: 'g',
    says: assumed
      ? `Line economics v${ws.lossEngineEconomics?.version ?? 1} saved — some fields still Assumed until you confirm them.`
      : `Line economics v${ws.lossEngineEconomics?.version ?? 1} ready.`,
    complete: true,
  };
}

function knownMaker(ws: Pick<Workspace, 'known'>): boolean {
  const fact = ws.known?.packsPerMin;
  return fact?.how === 'document' && (fact.source?.quote ?? '').includes(MAKER_RATE_LABEL);
}

/** The rate's source on a new economics version. A maker label is kept only while the packs-a-minute figure is still that rate. */
function rateSourceForSnapshot(ws: Workspace): Pick<LossEngineEconomicsRecord, 'packsPerMinSource' | 'makerPageTitle' | 'makerSourceUrl' | 'makerRateId'> {
  const prior = ws.lossEngineEconomics;
  const live = ws.packsPerMin;
  const same = prior?.packsPerMin == null || live === prior.packsPerMin;
  if (prior?.packsPerMinSource === 'line') return { packsPerMinSource: 'line' };
  if (prior?.packsPerMinSource === 'maker' && same) {
    return {
      packsPerMinSource: 'maker',
      ...(prior.makerPageTitle ? { makerPageTitle: prior.makerPageTitle } : {}),
      ...(prior.makerSourceUrl ? { makerSourceUrl: prior.makerSourceUrl } : {}),
      ...(prior.makerRateId ? { makerRateId: prior.makerRateId } : {}),
    };
  }
  if (prior?.packsPerMinSource === 'maker' && !same) return { packsPerMinSource: 'line' };
  if (knownMaker(ws) && same) {
    const fact = ws.known?.packsPerMin;
    return {
      packsPerMinSource: 'maker',
      ...(fact?.source?.label ? { makerPageTitle: fact.source.label } : {}),
      ...(fact?.source?.id ? { makerSourceUrl: fact.source.id } : {}),
    };
  }
  return {};
}

export function snapshotEconomics(ws: Workspace, assumed = false): LossEngineEconomicsRecord {
  const eco = economicsFromWorkspace(ws);
  const source = rateSourceForSnapshot(ws);
  return {
    version: (ws.lossEngineEconomics?.version ?? 0) + 1,
    savedAt: Date.now(),
    crew: ws.crew,
    labourRatePerHour: ws.labourRatePerHour,
    labourBurden: ws.labourBurden,
    packsPerMin: ws.packsPerMin,
    marginPerPack: ws.marginPerPack,
    scrapPerReject: ws.materialsPerPack,
    ...(eco?.labourPerHourPence !== undefined ? { labourPerHourPence: eco.labourPerHourPence } : {}),
    ...source,
    assumed,
  };
}

/** The owner typed a packs-a-minute figure on the line. A different number is the line's own rate, so the maker label comes off. */
export function packsPerMinEdited(ws: Workspace, next: number | undefined): Partial<Workspace> {
  const patch: Partial<Workspace> = { packsPerMin: next };
  if (next === ws.packsPerMin) return patch;
  if (ws.known?.packsPerMin) {
    const known = { ...ws.known };
    delete known.packsPerMin;
    patch.known = known;
  }
  const snap = ws.lossEngineEconomics;
  if (snap?.packsPerMinSource === 'maker') {
    const nextSnap: LossEngineEconomicsRecord = { ...snap, packsPerMinSource: 'line' };
    delete nextSnap.makerPageTitle;
    delete nextSnap.makerSourceUrl;
    delete nextSnap.makerRateId;
    patch.lossEngineEconomics = nextSnap;
  }
  return patch;
}

export function lineEconomicsFromRecord(rec: LossEngineEconomicsRecord): LineEconomics | undefined {
  if (!rec.crew || !rec.labourRatePerHour || !rec.packsPerMin) return undefined;
  return {
    crew: rec.crew,
    wagePencePerHour: poundsToPence(rec.labourRatePerHour),
    burdenThousandths: Math.round((rec.labourBurden && rec.labourBurden > 0 ? rec.labourBurden : 1) * 1000),
    ratePerMin: rec.packsPerMin,
    ...(rec.marginPerPack !== undefined ? { marginPencePerPack: poundsToPence(rec.marginPerPack) } : {}),
    ...(rec.scrapPerReject !== undefined ? { scrapPencePerReject: poundsToPence(rec.scrapPerReject) } : {}),
    ...(rec.labourPerHourPence !== undefined ? { labourPerHourPence: rec.labourPerHourPence } : {}),
    version: rec.version,
    assumed: rec.assumed,
  };
}