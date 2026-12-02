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
