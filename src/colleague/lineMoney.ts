/* A named line losing money, answered in code (2 December).
 * "Show me why Line 10 is losing money. Then present it to the shift leaders."
 * is not a briefing of charts already on the reply, and it is not a dashboard
 * conversion. Those paths reused site-wide charts. This one filters to the
 * named line through query_data, draws only those results, and says when the
 * rows locate the variance without establishing a cause. */
import { capabilityByName, runCall } from '../capabilities/registry';
import type { CapCall, CapCtx, CapResult, ColleagueWorkbook } from '../capabilities/types';
import { getStudy } from '../db';
import type { ToolStudy } from '../lib/study';
import type { ColumnProfile, SheetProfile, WorkbookProfile } from '../lib/workbook/read';
import { uid } from '../lib/ids';
import type { Used } from './conversation';
import { usedOf } from './turnRules';
import type { Step } from './colleagueAsk';

export const LINE_MONEY_MARK = 'Where the variance sits is not why';
export const FILM_CHIP = 'Make the six-second film';

export interface LineMoneyAsk { line: string; present: boolean }

const ASK = /^(?:please )?(?:show me |tell me |explain )?why (line \d+) is losing money(?:[.!?]+)?(?: (?:then|and) (?:present|brief) (?:it|this|that)(?: (?:to|for) (?:the |our )?(?:shift leaders|team|board|customer)))?[.!?]*$/i;

/** The whole sentence, or nothing. Extra words stay with the model. */
export function lineMoneyAsk(words: string): LineMoneyAsk | null {
  const body = words.trim().replace(/\s+/g, ' ').replace(/^(?:hey |ok )?luna[, ]+/i, '');
  const m = ASK.exec(body);
  if (!m) return null;
  const n = /line\s*(\d+)/i.exec(m[1]);
  if (!n) return null;
  return { line: `Line ${n[1]}`, present: /(?:then|and) (?:present|brief)/i.test(body) };
}

const low = (s: string) => s.trim().toLowerCase();
const col = (sheet: SheetProfile, name: string) => sheet.columns.find(c => low(c.name) === name);
const moneyScore = (c: ColumnProfile) => (/£|gbp/i.test(c.name) ? 2 : 0) + (/actual direct/i.test(c.name) ? 2 : 0) + (/variance/i.test(c.name) ? 1 : 0);

function moneyColumn(sheet: SheetProfile): ColumnProfile | undefined {
  const nums = sheet.columns.filter(c => c.type === 'number' && /variance|p\s*&\s*l|profit/i.test(c.name) && !c.seq);
  return nums.sort((a, b) => moneyScore(b) - moneyScore(a) || a.name.localeCompare(b.name))[0];
}

interface Fit { sheet: SheetProfile; line: ColumnProfile; shift: ColumnProfile; product: ColumnProfile; money: ColumnProfile }

function fitSheet(p: WorkbookProfile): Fit | undefined {
  const fits = p.sheets.filter(s => s.state === 'visible').map(sheet => {
    const line = col(sheet, 'line'), shift = col(sheet, 'shift'), product = col(sheet, 'product'), money = moneyColumn(sheet);
    return line && shift && product && money ? { sheet, line, shift, product, money } : undefined;
  }).filter((x): x is Fit => !!x);
  if (fits.length !== 1) return undefined;
  return fits[0];
}

const EVIDENCE: { kind: string; re: RegExp }[] = [
  { kind: 'downtime or stops', re: /downtime|\bstops?\b/i },
  { kind: 'rejects', re: /reject/i },
  { kind: 'changeovers', re: /change-?over/i },
  { kind: 'labour', re: /labour|labor/i },
  { kind: 'speed', re: /\bspeed\b/i },
];

/** No new figure. Names the records that would be needed, and refuses a cause. */
export function gapWords(sheetNames: readonly string[], usedSheet: string): string {
  const others = sheetNames.filter(n => low(n) !== low(usedSheet));
  const found = EVIDENCE.filter(e => others.some(n => e.re.test(n))).map(e => e.kind);
  const place = 'A shift or a product is a place the variance sits, not a cause.';
  if (!found.length) return `${LINE_MONEY_MARK} the line is losing money. This workbook does not hold downtime, stops, rejects, changeovers, labour or speed. Those records would be the evidence that could help. ${place}`;
  const list = found.join(', ');
  return `${LINE_MONEY_MARK} the line is losing money. This workbook has ${list}. ${found.length === 1 ? 'That sheet was' : 'Those sheets were'} not used as a cause, because ${found.length === 1 ? 'it is' : 'they are'} not joined to these variance rows. ${place}`;
}

export interface LineMoneyOut { ok: boolean; reply: string; used: Used[]; says: string[] }

async function call(ctx: CapCtx, name: string, input: Record<string, unknown>, used: Used[]): Promise<CapResult> {
  const cap = capabilityByName(name);
  const stepCall: CapCall = { id: uid(), name, input };
  if (!cap) {
    const missing: CapResult = { ok: false, why: `The app has no ${name}.` };
    used.push(usedOf({ call: stepCall, title: name, kind: 'local', status: 'failed', says: missing.why, refs: [] } as Step));
    return missing;
  }
  const r = await runCall(ctx, stepCall, { confirmed: false });
  used.push(usedOf({
    call: stepCall, title: cap.title, kind: cap.kind, status: r.ok ? 'done' : 'failed',
    says: r.ok ? r.says : r.why, refs: r.ok ? r.refs : [], input,
  } as Step));
  return r;
}

function booksOf(study: ToolStudy | undefined): ColleagueWorkbook[] {
  const w = (study?.facts as { workbooks?: unknown } | undefined)?.workbooks;
  return Array.isArray(w) ? w as ColleagueWorkbook[] : [];
}
