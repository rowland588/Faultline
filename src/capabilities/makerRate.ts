/* A maker's published rated speed (6 December 2026). The number is the one on the page. Saving it does not
 * make it the factory's rate. Writing it as the line's ideal rate is a separate card, labelled exactly
 * "the maker's published rate, not the factory's actual rate". No leaves both untouched. */
import { getWorkspace, updateWorkspace } from '../db';
import { getMakerRate, listMakerRates, putMakerRate } from '../db/makerRates';
import { uid } from '../lib/ids';
import { isoDay } from '../lib/weeks';
import {
  MAKER_RATE_LABEL, makerKnownQuote, makerRateCardText, toPacksPerMin, type MakerRate,
} from '../lib/makerRate';
import type { Workspace } from '../types';
import { mayEdit } from './access';
import { checkObject } from './check';
import type { CapResult, Capability } from './types';

const FIELDS = {
  maker: { kind: 'string' as const, label: 'the maker', max: 80, required: true },
  model: { kind: 'string' as const, label: 'the model', max: 80, required: true },
  ratedSpeed: { kind: 'num' as const, label: 'the rated speed on the page', min: 0, required: true },
  unit: { kind: 'string' as const, label: 'the unit on the page', max: 40, required: true },
  conditions: { kind: 'string' as const, label: 'the conditions or format on the page', max: 200 },
  sourceUrl: { kind: 'string' as const, label: 'the page address', max: 400, required: true, pattern: /^https?:\/\/\S+$/i, patternSays: 'The page address must be an http or https link.' },
  pageTitle: { kind: 'string' as const, label: 'the page title', max: 160, required: true },
  foundOn: { kind: 'day' as const, label: 'the day it was found', required: true },
};

interface SaveIn {
  maker: string;
  model: string;
  ratedSpeed: number;
  unit: string;
  conditions?: string;
  sourceUrl: string;
  pageTitle: string;
  foundOn: string;
}

interface ApplyIn extends Partial<SaveIn> {
  lineId: string;
  recordId?: string;
}

const APPLY_FIELDS = {
  lineId: { kind: 'string' as const, label: 'the line', max: 80, required: true },
  recordId: { kind: 'string' as const, label: 'the stored maker record', max: 80 },
  maker: { kind: 'string' as const, label: 'the maker', max: 80 },
  model: { kind: 'string' as const, label: 'the model', max: 80 },
  ratedSpeed: { kind: 'num' as const, label: 'the rated speed on the page', min: 0 },
  unit: { kind: 'string' as const, label: 'the unit on the page', max: 40 },
  conditions: { kind: 'string' as const, label: 'the conditions or format on the page', max: 200 },
  sourceUrl: { kind: 'string' as const, label: 'the page address', max: 400, pattern: /^https?:\/\/\S+$/i, patternSays: 'The page address must be an http or https link.' },
  pageTitle: { kind: 'string' as const, label: 'the page title', max: 160 },
  foundOn: { kind: 'day' as const, label: 'the day it was found' },
};

function figureOf(input: SaveIn, id: string, at: number, prior?: MakerRate): MakerRate | { why: string } {
  if (!(input.ratedSpeed > 0)) return { why: 'The rated speed on the page has to be a number above zero. It is not estimated.' };
  const packsPerMin = toPacksPerMin(input.ratedSpeed, input.unit);
  return {
    id,
    maker: input.maker,
    model: input.model,
    ratedSpeed: input.ratedSpeed,
    unit: input.unit,
    ...(packsPerMin != null ? { packsPerMin } : {}),
    ...(input.conditions ? { conditions: input.conditions } : {}),
    sourceUrl: input.sourceUrl,
    pageTitle: input.pageTitle,
    foundOn: input.foundOn,
    confirmed: prior?.confirmed ?? false,
    ...(prior?.confirmedOn ? { confirmedOn: prior.confirmedOn } : {}),
    appliedLineIds: prior?.appliedLineIds ?? [],
    updatedAt: at,
  };
}

function samePage(a: MakerRate, b: SaveIn): boolean {
  return a.maker.trim().toLowerCase() === b.maker.trim().toLowerCase()
    && a.model.trim().toLowerCase() === b.model.trim().toLowerCase()
    && a.sourceUrl === b.sourceUrl
    && a.ratedSpeed === b.ratedSpeed;
}

export async function rememberMakerRate(input: SaveIn, at: number, confirm: boolean): Promise<MakerRate | { why: string }> {
  const prior = (await listMakerRates()).find(r => samePage(r, input));
  const built = figureOf(input, prior?.id ?? uid(), at, prior);
  if ('why' in built) return built;
  const row: MakerRate = confirm
    ? { ...built, confirmed: true, confirmedOn: isoDay(at) }
    : built;
  await putMakerRate(row);
  return row;
}

function lineHasRate(ws: Workspace): boolean {
  return (ws.lossEngineEconomics?.packsPerMin ?? 0) > 0 || (ws.packsPerMin ?? 0) > 0;
}

function alreadyThis(ws: Workspace, row: MakerRate): boolean {
  const quote = ws.known?.packsPerMin?.source?.quote ?? '';
  return ws.known?.packsPerMin?.how === 'document' && quote.includes(MAKER_RATE_LABEL) && ws.known.packsPerMin.source?.id === row.sourceUrl
    && ws.packsPerMin === row.packsPerMin;
}

/** Write the published rate as the line's ideal rate. Refuses when the line already has a different rate. */
export async function writeIdealFromMaker(lineId: string, row: MakerRate, at: number): Promise<{ ok: true; says: string } | { ok: false; why: string }> {
  if (!(row.packsPerMin && row.packsPerMin > 0)) return { ok: false, why: `“${row.unit}” does not convert to packs a minute. It stays the maker's figure and is not written as the line's rate.` };
  const ws = await getWorkspace(lineId);
  if (!ws || ws.archived) return { ok: false, why: 'There is no line with that id.' };
  if (lineHasRate(ws) && !alreadyThis(ws, row)) return { ok: false, why: 'The line already has a rate. Nothing was written.' };
  const quote = makerKnownQuote(row.ratedSpeed, row.unit);
  const next: Workspace = {
    ...ws,
    packsPerMin: row.packsPerMin,
    known: {
      ...ws.known,
      packsPerMin: { how: 'document', at, source: { kind: 'document', label: row.pageTitle, quote, id: row.sourceUrl } },
    },
    lossEngineEconomics: {
      version: (ws.lossEngineEconomics?.version ?? 0) + 1,
      savedAt: at,
      crew: ws.lossEngineEconomics?.crew ?? ws.crew,
      labourRatePerHour: ws.lossEngineEconomics?.labourRatePerHour ?? ws.labourRatePerHour,
      labourBurden: ws.lossEngineEconomics?.labourBurden ?? ws.labourBurden,
      packsPerMin: row.packsPerMin,
      marginPerPack: ws.lossEngineEconomics?.marginPerPack ?? ws.marginPerPack,
      scrapPerReject: ws.lossEngineEconomics?.scrapPerReject ?? ws.materialsPerPack,
      assumed: true,
      packsPerMinSource: 'maker',
      makerPageTitle: row.pageTitle,
      makerSourceUrl: row.sourceUrl,
      makerRateId: row.id,
    },
  };
  await updateWorkspace(next);
  const applied = row.appliedLineIds.includes(lineId) ? row.appliedLineIds : [...row.appliedLineIds, lineId];
  await putMakerRate({ ...row, confirmed: true, confirmedOn: isoDay(at), appliedLineIds: applied, updatedAt: at });
  return { ok: true, says: `${ws.name} ideal rate is ${row.packsPerMin} packs a minute. ${MAKER_RATE_LABEL}.` };
}

export const saveMakerRate: Capability = {
  name: 'save_maker_rate', title: 'Keep the maker’s rate', kind: 'write',
  validate: raw => {
    const c = checkObject(raw, FIELDS);
    if (!c.ok) return c;
    const i = c.input as unknown as SaveIn;
    if (!(i.ratedSpeed > 0)) return { ok: false, why: 'The rated speed on the page has to be a number above zero. It is not estimated.' };
    return { ok: true, input: i };
  },
  allowed: async ctx => mayEdit(ctx),
  async preview(_ctx, input: SaveIn) {
    const packs = toPacksPerMin(input.ratedSpeed, input.unit);
    const note = packs == null ? 'This unit does not convert to packs a minute, so it will not be offered as a line’s ideal rate.' : `Kept as ${packs} packs a minute when a line asks.`;
    return [`Keep the maker’s published figure. This does not write the factory’s rate.`, `${input.maker} ${input.model}: ${input.ratedSpeed} ${input.unit}.`, input.pageTitle, input.sourceUrl, note].join('\n');
  },
  async run(ctx, input: SaveIn): Promise<CapResult> {
    const row = await rememberMakerRate(input, ctx.now, true);
    if ('why' in row) return { ok: false, why: row.why };
    const packs = row.packsPerMin != null ? ` ${row.packsPerMin} packs a minute when a line has none.` : '';
    return { ok: true, says: `Kept ${row.maker} ${row.model} at ${row.ratedSpeed} ${row.unit}, from ${row.pageTitle}.${packs} It is not the factory’s rate.`, refs: [], data: { id: row.id } };
  },
};

export const applyMakerRate: Capability = {
  name: 'apply_maker_rate', title: 'Use the maker’s published rate', kind: 'write',
  validate: raw => {
    const c = checkObject(raw, APPLY_FIELDS);
    if (!c.ok) return c;
    const i = c.input as unknown as ApplyIn;
    if (!i.recordId && !(i.maker && i.model && i.ratedSpeed && i.unit && i.sourceUrl && i.pageTitle && i.foundOn)) {
      return { ok: false, why: 'Name the stored record, or give the maker, model, the number on the page, its unit, the page title, its address and the day it was found.' };
    }
    if (i.ratedSpeed != null && !(i.ratedSpeed > 0)) return { ok: false, why: 'The rated speed on the page has to be a number above zero. It is not estimated.' };
    return { ok: true, input: i };
  },
  allowed: async (ctx, input: ApplyIn) => {
    const ws = await getWorkspace(input.lineId);
    if (!ws || ws.archived) return { ok: false, why: 'There is no line with that id.' };
    return mayEdit(ctx);
  },
  async preview(ctx, input: ApplyIn) {
    const row = await resolveApply(input, ctx.now, false);
    if ('why' in row) return row.why;
    const ws = await getWorkspace(input.lineId);
    if (ws && lineHasRate(ws) && !alreadyThis(ws, row)) return 'The line already has a rate. Nothing will be written.';
    return makerRateCardText({ ...row, effect: "OEE performance would be based on the maker's published rate." });
  },
  async run(ctx, input: ApplyIn): Promise<CapResult> {
    const looked = await resolveApply(input, ctx.now, false);
    if ('why' in looked) return { ok: false, why: looked.why };
    const ws = await getWorkspace(input.lineId);
    if (ws && lineHasRate(ws) && !alreadyThis(ws, looked)) return { ok: false, why: 'The line already has a rate. Nothing was written.' };
    const row = await resolveApply(input, ctx.now, true);
    if ('why' in row) return { ok: false, why: row.why };
    const wrote = await writeIdealFromMaker(input.lineId, row, ctx.now);
    if (!wrote.ok) return wrote;
    return { ok: true, says: wrote.says, refs: [{ kind: 'line', id: input.lineId, label: 'The line', href: `/lines/${input.lineId}` }], data: { id: row.id, packsPerMin: row.packsPerMin } };
  },
};

async function resolveApply(input: ApplyIn, at: number, persist: boolean): Promise<MakerRate | { why: string }> {
  if (input.recordId) {
    const row = await getMakerRate(input.recordId);
    if (!row) return { why: 'That maker record is not on this device.' };
    return row;
  }
  const save = input as SaveIn;
  if (!persist) {
    const built = figureOf(save, 'preview', at);
    return built;
  }
  const row = await rememberMakerRate(save, at, false);
  return row;
}

export const MAKER_RATE: readonly Capability[] = [saveMakerRate, applyMakerRate];
