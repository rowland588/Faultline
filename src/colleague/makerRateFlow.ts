/* The loss-report confirm card. The report is not given the maker's rate until Yes. No writes nothing. */
import { getStudy, getWorkspace, listAllAssets, listWorkspaces, patchStudy } from '../db';
import { listMakerRates } from '../db/makerRates';
import { writeIdealFromMaker } from '../capabilities/makerRate';
import { appendTurn, changeTurn, factsOfConversation, turnsOfConversation, WHO } from './conversation';
import { immediateFromWorkbook } from './immediateAttach';
import { uid } from '../lib/ids';
import { effectOf, MAKER_RATE_LABEL, pickMakerRate, pickedMaker, type MachineRef, type MakerLineChoice, type MakerRate, type MakerRateAsk } from '../lib/makerRate';
import { workbooks } from '../lib/workbook/client';
import { fileCarriesRate, lossReport, type ImmediateInput, type LineMoney } from '../lib/immediate/lossReport';
import { activeClientNow } from '../lib/activeClient';
import { liveProductionLines } from '../lib/lines';
import type { Workspace } from '../types';
import type { TurnStudy } from './turnStudy';
import type { CapCtx } from '../capabilities/types';

export type { MakerRateAsk };

/** A maker label only while the packs-a-minute figure is still that published rate.
 *  A line rate the owner typed, or a snapshot marked as the line's own, is not labelled as the maker's. */
export function makerBasisOf(line: Pick<Workspace, 'known' | 'lossEngineEconomics' | 'packsPerMin'>): Pick<LineMoney, 'rateBasis' | 'makerTitle'> {
  const snap = line.lossEngineEconomics;
  if (snap?.packsPerMinSource === 'line') return {};
  const live = line.packsPerMin;
  if (live != null && snap?.packsPerMin != null && live !== snap.packsPerMin) return {};
  const fact = line.known?.packsPerMin;
  const quote = fact?.source?.quote ?? '';
  if (fact?.how === 'document' && quote.includes(MAKER_RATE_LABEL)) {
    return { rateBasis: 'maker', ...(fact.source?.label ? { makerTitle: fact.source.label } : {}) };
  }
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

const LINE_HEAD = /^(line|production line|line name|line code|line no|line number|line id|line ref|prod line|packing line)$/i;

function sameName(a: string, b: string): boolean {
  return a.trim().replace(/\s+/g, ' ').toLowerCase() === b.trim().replace(/\s+/g, ' ').toLowerCase();
}

/** Line names written in the file, from a column headed as a line. */
export function lineNamesIn(input: ImmediateInput): string[] {
  const out: string[] = [];
  for (const sheet of input.sheets) {
    sheet.columns.forEach((col, idx) => {
      const head = col.name.toLowerCase().replace(/[_./()-]+/g, ' ').replace(/\s+/g, ' ').trim();
      if (!LINE_HEAD.test(head)) return;
      for (const row of sheet.rows) {
        const v = row[idx];
        if (typeof v === 'string' && v.trim().length >= 2) out.push(v.trim().replace(/\s+/g, ' '));
      }
    });
  }
  const seen = new Set<string>();
  return out.filter(n => {
    const k = n.toLowerCase();
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
}

function lineHasOwnRate(line: Workspace): boolean {
  return (line.packsPerMin ?? 0) > 0 || (line.lossEngineEconomics?.packsPerMin ?? 0) > 0;
}

function choiceOf(line: Workspace, hit: MakerRate): MakerLineChoice {
  return {
    id: line.id,
    name: line.name,
    ...(hit.id.startsWith('preview') ? {} : { recordId: hit.id }),
    maker: hit.maker,
    model: hit.model,
    ratedSpeed: hit.ratedSpeed,
    unit: hit.unit,
    packsPerMin: hit.packsPerMin ?? 0,
    ...(hit.conditions ? { conditions: hit.conditions } : {}),
    sourceUrl: hit.sourceUrl,
    pageTitle: hit.pageTitle,
    foundOn: hit.foundOn,
  };
}

async function linesInHand(customer?: string): Promise<Workspace[]> {
  const lines = await liveProductionLines(await listWorkspaces());
  const named = customer?.trim();
  if (named) return lines.filter(l => sameName(l.clientName ?? '', named));
  const ac = await activeClientNow();
  if (ac.client) return lines.filter(l => sameName(l.clientName ?? '', ac.client));
  if (ac.several) return [];
  return lines;
}

function heldCustomer(held: { customer?: string } | undefined, line?: Workspace): string | undefined {
  return held?.customer?.trim() || line?.clientName?.trim() || undefined;
}

function shadowEffect(input: ImmediateInput, hit: MakerRate): string {
  const shadow = lossReport({
    ...input,
    line: { ...input.line, packsPerMin: hit.packsPerMin, rateBasis: 'maker', makerTitle: hit.pageTitle },
  });
  return effectOf(shadow.text) || "OEE performance would be based on the maker's published rate.";
}

function askFromHit(hit: MakerRate, fileId: string, effect: string, customer: string | undefined, force: ImmediateInput['force'], lineId?: string, lineName?: string, lineChoices?: MakerLineChoice[]): MakerRateAsk {
  return {
    ...(lineId ? { lineId } : {}),
    ...(lineName ? { lineName } : {}),
    ...(lineChoices?.length ? { lineChoices } : {}),
    fileId,
    ...(hit.id.startsWith('preview') ? {} : { recordId: hit.id }),
    maker: hit.maker, model: hit.model, ratedSpeed: hit.ratedSpeed, unit: hit.unit, packsPerMin: hit.packsPerMin ?? 0,
    ...(hit.conditions ? { conditions: hit.conditions } : {}),
    sourceUrl: hit.sourceUrl, pageTitle: hit.pageTitle, foundOn: hit.foundOn,
    effect,
    ...(customer ? { customer } : {}),
    ...(force ? { force } : {}),
  };
}

/** A card only when the file has no rate column and the line has no ideal rate, and a stored figure matches a machine.
 *  With no line (a first drop), the card asks which line, or offers the rate for the line the file names. Yes is still required. */
export async function makerAskFor(input: ImmediateInput, lineId: string | undefined, fileId: string, found?: MakerRate, held?: { customer?: string; lineName?: string }): Promise<MakerRateAsk | undefined> {
  if (fileCarriesRate(input)) return undefined;
  if ((input.line?.packsPerMin ?? 0) > 0) return undefined;
  const records = await listMakerRates();
  if (lineId) return askOnLine(input, lineId, fileId, records, found, held);
  return askWithoutLine(input, fileId, records, found, held);
}

async function askOnLine(input: ImmediateInput, lineId: string, fileId: string, records: readonly MakerRate[], found: MakerRate | undefined, held: { customer?: string; lineName?: string } | undefined, note?: string): Promise<MakerRateAsk | undefined> {
  const [machines, line] = await Promise.all([machinesOfLine(lineId), getWorkspace(lineId)]);
  const picked = pickedMaker(records, machines, found);
  if (!picked?.rate.packsPerMin) return undefined;
  const effect = [note, picked.bottleneck, shadowEffect(input, picked.rate)].filter(Boolean).join('\n');
  return askFromHit(picked.rate, fileId, effect, heldCustomer(held, line), input.force, lineId, line?.name);
}

async function choicesOn(lines: readonly Workspace[], records: readonly MakerRate[], found?: MakerRate): Promise<MakerLineChoice[]> {
  const choices: MakerLineChoice[] = [];
  for (const line of lines) {
    if (lineHasOwnRate(line)) continue;
    const hit = pickMakerRate(records, await machinesOfLine(line.id), found);
    if (!hit?.packsPerMin) continue;
    choices.push(choiceOf(line, hit));
  }
  return choices.sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));
}

function chooseAsk(choices: MakerLineChoice[], records: readonly MakerRate[], found: MakerRate | undefined, fileId: string, customer: string | undefined, force: ImmediateInput['force']): MakerRateAsk {
  const head = records.find(r => r.id === choices[0].recordId) ?? found;
  const shown: MakerRate = head?.packsPerMin ? head : {
    id: choices[0].recordId || 'preview',
    maker: choices[0].maker, model: choices[0].model, ratedSpeed: choices[0].ratedSpeed, unit: choices[0].unit,
    packsPerMin: choices[0].packsPerMin, sourceUrl: choices[0].sourceUrl, pageTitle: choices[0].pageTitle,
    foundOn: choices[0].foundOn, confirmed: false, appliedLineIds: [], updatedAt: 0,
    ...(choices[0].conditions ? { conditions: choices[0].conditions } : {}),
  };
  const listed = choices.map(c => `${c.name} — ${c.maker} ${c.model}, ${c.packsPerMin} packs a minute.`);
  const effect = [MAKER_RATE_LABEL, 'Which line should this apply to?', ...listed, 'Nothing is written until you name the line and confirm.'].join('\n');
  return askFromHit(shown, fileId, effect, customer, force, undefined, undefined, choices);
}

async function askWithoutLine(input: ImmediateInput, fileId: string, records: readonly MakerRate[], found: MakerRate | undefined, held: { customer?: string; lineName?: string } | undefined): Promise<MakerRateAsk | undefined> {
  const scoped = await linesInHand(held?.customer);
  const customer = held?.customer?.trim() || undefined;
  const named = held?.lineName?.trim() ? [held.lineName.trim()] : lineNamesIn(input);
  if (named.length === 1) {
    const exact = scoped.find(l => sameName(l.name, named[0]));
    if (exact) {
      if (lineHasOwnRate(exact)) return undefined;
      return askOnLine(input, exact.id, fileId, records, found, held, `Offered for ${exact.name}.`);
    }
  }
  const pool = named.length > 1 ? scoped.filter(l => named.some(n => sameName(l.name, n))) : scoped;
  const choices = await choicesOn(pool, records, found);
  if (choices.length === 1) return askOnLine(input, choices[0].id, fileId, records, found, held, `Offered for ${choices[0].name}.`);
  if (choices.length < 2) return undefined;
  return chooseAsk(choices, records, found, fileId, customer, input.force);
}

export async function answerMakerRate(c: CapCtx & { conversationId: string }, turnId: string, yes: boolean): Promise<boolean> {
  const study = await getStudy(c.conversationId);
  if (!study) return false;
  const turns = turnsOfConversation(factsOfConversation(study));
  const turn = turns.find(t => t.id === turnId);
  const ask = turn?.makerRateAsk;
  if (!ask || ask.answer) return false;
  if (!yes) {
    await changeTurn(patchStudy, c.conversationId, turnId, t => ({ ...t, makerRateAsk: { ...ask, answer: 'no' } }));
    return true;
  }
  if (!ask.lineId) {
    const names = (ask.lineChoices ?? []).map(l => l.name);
    const which = names.length ? `Which line should this apply to? ${names.join(', ')}.` : 'Which line should this apply to?';
    await appendTurn(patchStudy, c.conversationId, {
      id: uid(), at: c.now, who: WHO, kind: 'reply',
      text: `${which} Nothing is written until you name the line and confirm.`,
      byCode: true, workbookReceipt: true,
    });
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
    const customer = turn?.mappingAsk?.customer ?? turn?.columnMemory?.customer ?? ask.customer;
    const report = await immediateFromWorkbook(ask.fileId, profile, {
      line: money,
      ...(customer ? { customer } : {}),
      ...(ask.force ? { force: ask.force } : {}),
    });
    text = report.text;
  } catch {
    text = `${wrote.says}\nOEE performance is based on the maker's published rate.`;
  }
  await appendTurn(patchStudy, c.conversationId, { id: uid(), at: c.now + 1, who: WHO, kind: 'reply', text, byCode: true, workbookReceipt: true });
  return true;
}

/** The line's money for a loss report. Packs a minute is the line's own figure when it has one;
 *  a saved economics snapshot is used only when the line has none, so a stale maker snapshot cannot override a rate the owner typed.
 *  attachWorkbook still has its own copy that reads the snapshot first. Switching that call to this function is Batch D's job. */
export function lineMoney(line: Workspace): LineMoney {
  const snap = line.lossEngineEconomics;
  const basis = makerBasisOf(line);
  const crew = snap?.crew ?? line.crew;
  const wagePerHour = snap?.labourRatePerHour ?? line.labourRatePerHour;
  const burden = snap?.labourBurden ?? line.labourBurden;
  const packsPerMin = line.packsPerMin ?? snap?.packsPerMin;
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

function soleChoice(text: string, choices: readonly MakerLineChoice[]): MakerLineChoice | undefined {
  const t = text.trim().toLowerCase();
  const hits = choices.filter(c => t === c.name.toLowerCase() || t.includes(c.name.toLowerCase()));
  return hits.length === 1 ? hits[0] : undefined;
}

function askForChoice(ask: MakerRateAsk, choice: MakerLineChoice): MakerRateAsk {
  return {
    ...ask,
    lineId: choice.id,
    lineName: choice.name,
    recordId: choice.recordId,
    maker: choice.maker,
    model: choice.model,
    ratedSpeed: choice.ratedSpeed,
    unit: choice.unit,
    packsPerMin: choice.packsPerMin,
    ...(choice.conditions ? { conditions: choice.conditions } : {}),
    sourceUrl: choice.sourceUrl,
    pageTitle: choice.pageTitle,
    foundOn: choice.foundOn,
  };
}

/** A spoken yes or no on the open maker-rate card. A line name, when the card is still asking which line, chooses it and still waits for Yes. */
export async function speakMakerRate(c: CapCtx & { conversationId: string }, text: string, readStudy?: TurnStudy): Promise<boolean> {
  // Only skip the lookup when there is no open card. Recheck before choosing a line or confirming.
  if (readStudy) {
    const chat = await readStudy();
    if (chat?.id !== c.conversationId || !turnsOfConversation(factsOfConversation(chat)).some(t => t.makerRateAsk && !t.makerRateAsk.answer)) return false;
  }
  const study = await getStudy(c.conversationId);
  if (!study) return false;
  const open = [...turnsOfConversation(factsOfConversation(study))].reverse().find(t => t.makerRateAsk && !t.makerRateAsk.answer);
  if (!open?.makerRateAsk) return false;
  const ask = open.makerRateAsk;
  if (!ask.lineId && ask.lineChoices?.length) {
    const choice = soleChoice(text, ask.lineChoices);
    if (choice) {
      const next = askForChoice(ask, choice);
      await changeTurn(patchStudy, c.conversationId, open.id, t => ({ ...t, makerRateAsk: next }));
      if (/^(yes|do it)\b/i.test(text.trim())) return answerMakerRate(c, open.id, true);
      await appendTurn(patchStudy, c.conversationId, {
        id: uid(), at: c.now, who: WHO, kind: 'reply',
        text: `Use this rate on ${choice.name}? Yes writes it as that line’s ideal rate. No changes nothing.`,
        byCode: true, workbookReceipt: true,
      });
      return true;
    }
  }
  const yes = YES.test(text.trim());
  const no = NO.test(text.trim());
  if (!yes && !no) return false;
  return answerMakerRate(c, open.id, yes);
}
