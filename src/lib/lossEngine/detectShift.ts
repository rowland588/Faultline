import { guessMapping, parseLossShiftCsv } from './importShiftCsv';

const TEXT_EXT = /\.(csv|tsv|txt)$/i;

/** A shift production file the Loss Engine can read — not a generic downtime reason table. */
export function looksLikeLossShiftFile(name: string, text?: string): boolean {
  if (!TEXT_EXT.test(name)) return false;
  if (!text?.trim()) return false;
  const first = text.trim().split(/\r?\n/)[0]?.toLowerCase() ?? '';
  const hints = ['sigma_minutes', 'good_packs', 'row_type', 'planned_co'];
  return hints.filter(h => first.includes(h)).length >= 2;
}

/** Accept a shift with a recorded production total, including zero. */
export function probeLossShift(text: string): { ok: boolean; refused: string[] } {
  const headers = text.trim().split(/\r?\n/)[0]?.split(/[,;\t]/) ?? [];
  const p = parseLossShiftCsv(text, guessMapping(headers));
  return { ok: p.refused.length === 0, refused: p.refused };
}
