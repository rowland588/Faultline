/* The loss-report confirm card. The report is not given the maker's rate until Yes. No writes nothing. */
import { getStudy, getWorkspace, listAllAssets, patchStudy } from '../db';
import { listMakerRates } from '../db/makerRates';
import { writeIdealFromMaker } from '../capabilities/makerRate';
import { appendTurn, changeTurn, factsOfConversation, turnsOfConversation, WHO } from './conversation';
import { immediateFromWorkbook } from './immediateAttach';
import { uid } from '../lib/ids';
import { effectOf, MAKER_RATE_LABEL, pickMakerRate, type MachineRef, type MakerRate, type MakerRateAsk } from '../lib/makerRate';
import { workbooks } from '../lib/workbook/client';
import { fileCarriesRate, lossReport, type ImmediateInput, type LineMoney } from '../lib/immediate/lossReport';
import type { Workspace } from '../types';
import type { CapCtx } from '../capabilities/types';

export type { MakerRateAsk };

export function makerBasisOf(line: Pick<Workspace, 'known' | 'lossEngineEconomics'>): Pick<LineMoney, 'rateBasis' | 'makerTitle'> {
  const fact = line.known?.packsPerMin;
  const quote = fact?.source?.quote ?? '';
  if (fact?.how === 'document' && quote.includes(MAKER_RATE_LABEL)) {
    return { rateBasis: 'maker', ...(fact.source?.label ? { makerTitle: fact.source.label } : {}) };
  }
  const snap = line.lossEngineEconomics;
  if (snap?.packsPerMinSource === 'maker') return { rateBasis: 'maker', ...(snap.makerPageTitle ? { makerTitle: snap.makerPageTitle } : {}) };
  return {};
}

export async function machinesOfLine(lineId: string): Promise<MachineRef[]> {
  const [line, assets] = await Promise.all([getWorkspace(lineId), listAllAssets()]);
  const fromAssets: MachineRef[] = assets.filter(a => a.workspaceId === lineId && !a.mergedInto).map(a => ({
    name: a.name, ...(a.model ? { model: a.model } : {}), ...(a.oem ? { maker: a.oem } : {}),
  }));
  const seen = new Set(fromAssets.map(m => m.name.toLowerCase()));
  for (const name of line?.assets ?? []) if (!seen.has(name.toLowerCase())) fromAssets.push({ name });
  return fromAssets;
}

/** A card only when the file has no rate column, the line has no ideal rate, and a stored figure matches a machine. */
export async function makerAskFor(input: ImmediateInput, lineId: string, fileId: string, found?: MakerRate): Promise<MakerRateAsk | undefined> {
  if (fileCarriesRate(input)) return undefined;
  if ((input.line?.packsPerMin ?? 0) > 0) return undefined;
  const [machines, records] = await Promise.all([machinesOfLine(lineId), listMakerRates()]);
  const hit = pickMakerRate(records, machines, found);
  if (!hit?.packsPerMin) return undefined;
  const shadow = lossReport({
    ...input,
    line: { ...input.line, packsPerMin: hit.packsPerMin, rateBasis: 'maker', makerTitle: hit.pageTitle },
  });
  return {
    lineId, fileId, recordId: hit.id.startsWith('preview') ? undefined : hit.id,
    maker: hit.maker, model: hit.model, ratedSpeed: hit.ratedSpeed, unit: hit.unit, packsPerMin: hit.packsPerMin,
    ...(hit.conditions ? { conditions: hit.conditions } : {}),
    sourceUrl: hit.sourceUrl, pageTitle: hit.pageTitle, foundOn: hit.foundOn,
    effect: effectOf(shadow.text) || "OEE performance would be based on the maker's published rate.",
  };
}

export async function answerMakerRate(c: CapCtx & { conversationId: string }, turnId: string, yes: boolean): Promise<boolean> {
  const study = await getStudy(c.conversationId);
  if (!study) return false;
  const turn = turnsOfConversation(factsOfConversation(study)).find(t => t.id === turnId);
  const ask = turn?.makerRateAsk;
  if (!ask || ask.answer) return false;
  if (!yes) {
    await changeTurn(patchStudy, c.conversationId, turnId, t => ({ ...t, makerRateAsk: { ...ask, answer: 'no' } }));
    return true;
  }
  const row: MakerRate = {
    id: ask.recordId || uid(),
    maker: ask.maker, model: ask.model, ratedSpeed: ask.ratedSpeed, unit: ask.unit, packsPerMin: ask.packsPerMin,
    ...(ask.conditions ? { conditions: ask.conditions } : {}),
    sourceUrl: ask.sourceUrl, pageTitle: ask.pageTitle, foundOn: ask.foundOn,
    confirmed: false, appliedLineIds: [], updatedAt: c.now,
  };
  const wrote = await writeIdealFromMaker(ask.lineId, row, c.now);
  if (!wrote.ok) {
    await changeTurn(patchStudy, c.conversationId, turnId, t => ({ ...t, makerRateAsk: { ...ask, answer: 'no' } }));
    await appendTurn(patchStudy, c.conversationId, { id: uid(), at: c.now, who: WHO, kind: 'reply', text: wrote.why, byCode: true, workbookReceipt: true });
    return true;
  }
  await changeTurn(patchStudy, c.conversationId, turnId, t => ({ ...t, makerRateAsk: { ...ask, answer: 'yes', recordId: row.id } }));
  let text = `${wrote.says}\nThe report is run again.`;
  try {
    const line = await getWorkspace(ask.lineId);
    const basis = line ? makerBasisOf(line) : { rateBasis: 'maker' as const, makerTitle: ask.pageTitle };
    const profile = await workbooks().profile(ask.fileId);
    const money = line ? lineMoney(line) : { packsPerMin: ask.packsPerMin, ...basis };
    const report = await immediateFromWorkbook(ask.fileId, profile, { line: money });
    text = report.text;
  } catch {
    text = `${wrote.says}\nOEE performance is based on the maker's published rate.`;
  }
  await appendTurn(patchStudy, c.conversationId, { id: uid(), at: c.now + 1, who: WHO, kind: 'reply', text, byCode: true, workbookReceipt: true });
  return true;
}

function lineMoney(line: Workspace): LineMoney {
  const snap = line.lossEngineEconomics;
  const basis = makerBasisOf(line);
  const crew = snap?.crew ?? line.crew;
  const wagePerHour = snap?.labourRatePerHour ?? line.labourRatePerHour;
  const burden = snap?.labourBurden ?? line.labourBurden;
  const packsPerMin = snap?.packsPerMin ?? line.packsPerMin;
  const marginPerPack = snap?.marginPerPack ?? line.marginPerPack;
  const scrapPerPack = snap?.scrapPerReject ?? line.materialsPerPack;
  return {
    ...(crew != null ? { crew } : {}),
    ...(wagePerHour != null ? { wagePerHour } : {}),
    ...(burden != null ? { burden } : {}),
    ...(packsPerMin != null ? { packsPerMin } : {}),
    ...(marginPerPack != null ? { marginPerPack } : {}),
    ...(scrapPerPack != null ? { scrapPerPack } : {}),
    ...basis,
  };
}

const YES = /^(yes|yes[,.]?\s+do it|do it)$/i;
const NO = /^(no|not now)$/i;

/** A spoken yes or no on the open maker-rate card. Anything else is left for Luna. */
export async function speakMakerRate(c: CapCtx & { conversationId: string }, text: string): Promise<boolean> {
  const yes = YES.test(text.trim());
  const no = NO.test(text.trim());
  if (!yes && !no) return false;
  const study = await getStudy(c.conversationId);
  if (!study) return false;
  const open = [...turnsOfConversation(factsOfConversation(study))].reverse().find(t => t.makerRateAsk && !t.makerRateAsk.answer);
  if (!open) return false;
  return answerMakerRate(c, open.id, yes);
}
