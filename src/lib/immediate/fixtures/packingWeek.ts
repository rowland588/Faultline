/* A fortnight of a packing line, as a client export: a stop log and a shift output sheet.
 * The totals below are worked by hand. The report is checked against them. */

export interface StopRow {
  date: string;
  shift: 'Days' | 'Nights';
  line: string;
  sku: string;
  operator: string;
  reason: string;
  mins: number | null;
}

export const PACKING_STOPS: readonly StopRow[] = [
  { date: '2026-11-02', shift: 'Nights', line: 'Line 2', sku: 'Salted', operator: 'Ana', reason: 'Film break', mins: 40 },
  { date: '2026-11-02', shift: 'Nights', line: 'Line 2', sku: 'Salted', operator: 'Ana', reason: 'Film break', mins: 40 },
  { date: '2026-11-02', shift: 'Nights', line: 'Line 2', sku: 'Salted', operator: 'Ana', reason: 'Ghost', mins: null },
  { date: '2026-11-02', shift: 'Days', line: 'Line 2', sku: 'Salted', operator: 'Ben', reason: 'Jam', mins: 10 },
  { date: '2026-11-03', shift: 'Nights', line: 'Line 2', sku: 'Salted', operator: 'Ana', reason: 'Film break', mins: 40 },
  { date: '2026-11-03', shift: 'Days', line: 'Line 2', sku: 'Plain', operator: 'Ben', reason: 'Jam', mins: 8 },
  { date: '2026-11-04', shift: 'Nights', line: 'Line 2', sku: 'Salted', operator: 'Ana', reason: 'No film', mins: 30 },
  { date: '2026-11-04', shift: 'Days', line: 'Line 2', sku: 'Salted', operator: 'Ben', reason: 'Changeover', mins: 20 },
  { date: '2026-11-09', shift: 'Nights', line: 'Line 2', sku: 'Salted', operator: 'Ana', reason: 'Film break', mins: 50 },
  { date: '2026-11-09', shift: 'Days', line: 'Line 2', sku: 'Salted', operator: 'Ben', reason: 'Jam', mins: 10 },
  { date: '2026-11-10', shift: 'Nights', line: 'Line 2', sku: 'Salted', operator: 'Ana', reason: 'Film break', mins: 50 },
  { date: '2026-11-10', shift: 'Days', line: 'Line 2', sku: 'Plain', operator: 'Ben', reason: 'Jam', mins: 8 },
  { date: '2026-11-11', shift: 'Nights', line: 'Line 2', sku: 'Salted', operator: 'Ana', reason: 'No film', mins: 36 },
  { date: '2026-11-11', shift: 'Days', line: 'Line 2', sku: 'Salted', operator: 'Ben', reason: 'Changeover', mins: 12 },
];

export const SHIFT_MINUTES = 480;
export const PACKS_PER_MIN = 10;

export const STOP_HEAD = ['Date', 'Shift', 'Line', 'SKU', 'Operator', 'Stop reason', 'Downtime (mins)'] as const;
export const OUTPUT_HEAD = ['Date', 'Shift', 'Line', 'Product code', 'Planned', 'Packs', 'Good', 'Rejects', 'Run time (mins)', 'Shift length'] as const;

/** Minutes that were actually recorded. The blank Ghost row is not zero. */
export const LOSS_MINUTES = PACKING_STOPS.reduce((n, r) => n + (r.mins ?? 0), 0);

export function outputRows(): { date: string; shift: string; line: string; downtime: number; run: number; planned: number; good: number }[] {
  const keys = new Map<string, number>();
  for (const s of PACKING_STOPS) {
    if (s.mins == null) continue;
    const k = `${s.date}|${s.shift}|${s.line}`;
    keys.set(k, (keys.get(k) ?? 0) + s.mins);
  }
  return [...keys.entries()].sort((a, b) => a[0].localeCompare(b[0])).map(([k, downtime]) => {
    const [date, shift, line] = k.split('|');
    const run = SHIFT_MINUTES - downtime;
    return { date, shift, line, downtime, run, planned: SHIFT_MINUTES * PACKS_PER_MIN, good: run * PACKS_PER_MIN };
  });
}
