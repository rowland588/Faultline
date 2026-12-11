import { workbookPurpose } from '../lib/workbook/purpose';
import type { WorkbookProfile } from '../lib/workbook/read';
import { dateHeading } from '../lib/workbook/dateHeading';
import type { ColleagueTurn } from './conversation';
import type { ColleagueWorkbook } from '../capabilities/types';
import { CLOUD_FILE_LIMIT } from '../lib/transcode';
import { PACK_OFFER } from '../lib/workbook/lookPack';

type ReadFile = { name: string; status: ColleagueWorkbook['status']; localOnly?: boolean; p?: WorkbookProfile; description?: string };
export function workbookReceipt(files: readonly ReadFile[], failed: readonly {name: string; why: string}[] = []): string {
  const messages: string[] = [];
  if (files.length === 1) {
    const f = files[0];
    messages.push(f.status === 'partial' ? `I could only read part of ${f.name}.` : `${f.name} is ready${f.localOnly ? ' on this device' : ''}.`);
  } else if (files.length > 1) {
    messages.push(`${files.length} workbooks are ready${files.some(f => f.localOnly) ? ' on this device' : ''}.`);
    const partial = files.filter(f => f.status === 'partial').length;
    if (partial) messages.push(`Only part of ${partial === 1 ? 'one workbook' : `${partial} workbooks`} could be read.`);
  }
  for (const f of failed) messages.push(`Couldn’t open ${f.name}. ${f.why}`);
  const readings = new Map<string, string[]>();
  for (const file of files) {
    if (!file.p) continue;
    const opening = workbookPurpose(file.p, file.description).opening;
    const names = readings.get(opening) ?? [];
    names.push(file.name);
    readings.set(opening, names);
  }
  const shown = [...readings].slice(0, 3);
  for (const [opening, names] of shown) {
    const label = files.length > 1 && readings.size > 1 ? (names.length === 1 ? names[0] : names[0] + ' and ' + (names.length - 1) + ' more') + ' — ' : '';
    messages.push(label + opening);
  }
  if (readings.size > shown.length) messages.push('The other workbooks are available in this chat too.');
  return messages.join(' ');
}

/** Match only the previous attachment handler's stock messages about a named workbook. */
export function legacyWorkbookReceipt(turn: ColleagueTurn, books: readonly ColleagueWorkbook[]): string | undefined {
  if (turn.kind !== 'reply' || !turn.byCode || turn.who !== 'The app' || turn.used?.length || !turn.text) return;
  const text = turn.text;
  const book = books.find(b => {
    const quoted = `“${b.name}”`;
    return (text.startsWith(quoted + ' has ') && (turn.suggestions?.[0] === PACK_OFFER || text.includes(' reads as a filled-in form, not a table'))) ||
      text.startsWith('I read ' + quoted + ', but I cannot tell by myself which sheet') ||
      text.startsWith('I read ' + quoted + ' but the first look could not be worked');
  });
  return book && workbookReceipt([{ ...book, localOnly: book.bytes > CLOUD_FILE_LIMIT }]);
}

/** Keep the measured findings in saved reports while retiring the obsolete date-as-person prompt. */
export function clearCalendarQuestion(turn: ColleagueTurn): ColleagueTurn {
  if (!turn.workbookReceipt || turn.mappingAsk?.role !== 'person' ||
      !turn.mappingAsk.options.some(option => dateHeading(option.column))) return turn;
  const text = (turn.text ?? '').replace(/(?:I am not sure which column is the person —|“[^”]+” on [^\n]+ looks like the person, from the values\.)[^\n]*?(?:I have not added (?:it|either) up\.)/g, '').trim();
  return { ...turn, text: text || 'I can read these columns by date.', suggestions: undefined, mappingAsk: undefined };
}
