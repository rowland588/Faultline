/* WHERE THE LOSS SITS — one read. The combinations are worked in lib/data/pattern. This only loads the
 * source the person is allowed to read and says what that code found. */
import type { Filter } from '../lib/workbook/query';
import { patternOf, rowsOfTable, type PatternCell } from '../lib/data/pattern';
import { askSource, fieldsOfSource, keepResult, resolveId } from './data';
import { anyone } from './access';
import { checkObject } from './check';
import { readOutOfHand } from './hand';
import type { CapCtx, CapResult, Capability, Checked } from './types';

interface PatternIn { source: string; sheet?: string; loss?: string; exposure?: string; from?: string; to?: string }

function validate(raw: unknown): Checked<PatternIn> {
  const c = checkObject(raw, {
    source: { kind: 'string', required: true, max: 120, label: 'the source' },
    sheet: { kind: 'string', max: 120, label: 'the sheet' },
    loss: { kind: 'string', max: 120, label: 'the loss field' },
    exposure: { kind: 'string', max: 120, label: 'the run field' },
    from: { kind: 'day', label: 'the first day' },
    to: { kind: 'day', label: 'the last day' },
  });
  if (!c.ok) return c;
  const from = typeof c.input.from === 'string' ? c.input.from : undefined;
  const to = typeof c.input.to === 'string' ? c.input.to : undefined;
  if ((from && !to) || (!from && to)) return { ok: false, why: 'from and to: both, as YYYY-MM-DD — or neither.' };
  if (from && to && from > to) return { ok: false, why: 'from must not be after to.' };
  return {
    ok: true,
    input: {
      source: String(c.input.source),
      ...(typeof c.input.sheet === 'string' ? { sheet: c.input.sheet } : {}),
      ...(typeof c.input.loss === 'string' ? { loss: c.input.loss } : {}),
      ...(typeof c.input.exposure === 'string' ? { exposure: c.input.exposure } : {}),
      ...(from && to ? { from, to } : {}),
    },
  };
}

async function workbookTable(ctx: CapCtx, input: PatternIn): Promise<{ fields: { name: string; type?: string }[]; cells: PatternCell[][]; notes: string[] } | { why: string }> {
  const fl = await fieldsOfSource(ctx, input.source, input.sheet);
  if (!fl.ok) return fl;
  const want = ['line', 'production line', 'day', 'date', 'shift day', 'shift', 'clock shift', 'product', 'sku', 'product code', 'product name', 'operator', 'operative', 'person', 'team', 'crew', 'downtime reason', 'stop reason', 'category', 'cause', 'fault', 'reason', 'downtime minutes', 'downtime (mins)', 'downtime mins', 'lost minutes', 'lost time', 'time lost', 'stop minutes', 'duration', 'minutes', 'run minutes', 'run time', 'run time (mins)', 'planned minutes'];
  const named = [input.loss, input.exposure].filter((n): n is string => !!n).map(n => n.toLowerCase());
  const have = fl.fields.filter(f => want.includes(f.name.toLowerCase()) || named.includes(f.name.toLowerCase()));
  const groupBy = have.filter(f => f.type !== 'number').map(f => f.name);
  const numbers = have.filter(f => f.type === 'number').map(f => f.name);
  if (!numbers.length) return { why: 'This sheet has no number to add up.' };
  const filters: Filter[] = [];
  const day = have.find(f => f.name.toLowerCase() === 'day' || f.name.toLowerCase() === 'date' || f.name.toLowerCase() === 'shift day');
  if (input.from && input.to && day) filters.push({ column: day.name, op: 'between', from: input.from, to: input.to });
  const asked = await askSource(ctx, input.source, fl.sheet, {
    measures: numbers.map(column => ({ op: 'sum' as const, column })),
    ...(groupBy.length ? { groupBy } : {}),
    ...(filters.length ? { filters } : {}),
    limit: 5000,
  });
  if (!asked.ok) {
    const held = asked.cannot;
    return { why: held && held.ok === false ? held.why : asked.why };
  }
  const fields = [...groupBy.map(name => ({ name, type: 'text' as const })), ...numbers.map(name => ({ name, type: 'number' as const }))];
  const cells = asked.result.groups.map(g => [...g.key, ...g.values] as PatternCell[]);
  const notes = asked.result.notes.filter(n => n.startsWith('More than'));
  return { fields, cells, notes };
}

export const readThePattern: Capability = {
  name: 'read_the_pattern', title: 'Where the loss sits', kind: 'read',
  validate: raw => validate(raw),
  allowed: anyone,
  async run(ctx: CapCtx, input: PatternIn): Promise<CapResult> {
    const blocked = await readOutOfHand({ source: input.source }, ctx);
    if (blocked) return { ok: false, why: blocked };
    const resolved = await resolveId(input.source, ctx);
    if ('why' in resolved) return { ok: false, why: resolved.why };
    const loaded = resolved.kind === 'dataset'
      ? { fields: resolved.dataset.fields, cells: resolved.dataset.rows, notes: [] as string[] }
      : await workbookTable(ctx, input);
    if ('why' in loaded) return { ok: false, why: loaded.why };
    const built = rowsOfTable(loaded.fields, loaded.cells, input);
    if ('why' in built) return { ok: false, why: built.why };
    const pattern = patternOf(built.rows, built.ask);
    const notes = [...loaded.notes, ...built.notes];
    if (resolved.kind === 'dataset' && resolved.dataset.kind === 'production') notes.push('These are the system’s own figures, not a measurement taken in the app.');
    const cuts = [pattern.worst, pattern.less].filter((c): c is NonNullable<typeof pattern.worst> => !!c);
    const kept = cuts.length ? await keepResult(ctx, {
      title: `Where the loss sits — ${built.lossName}`,
      source: { kind: resolved.kind === 'workbook' ? 'workbook' : 'dataset', id: input.source, name: resolved.kind === 'dataset' ? resolved.dataset.name : resolved.name, ...(input.sheet ? { sheet: input.sheet } : {}) },
      query: { pattern: { source: input.source, loss: built.lossName } },
      result: {
        sheet: resolved.kind === 'dataset' ? resolved.dataset.name : resolved.name,
        rowsScanned: loaded.cells.length, rowsMatched: built.rows.length,
        groups: cuts.map(c => ({ key: [c.where.map(w => w.value).join(', ')], values: [c.loss, c.exposure, c.per100], rows: c.occasions, refs: [] })),
        groupsTotal: cuts.length, totals: [pattern.totalLoss, null, null],
        measures: [built.lossName, built.exposureName ?? 'run', 'minutes in every 100 run'],
        groupBy: ['where'], skipped: [], notes,
      },
    }) : undefined;
    const id = kept && !('why' in kept) ? kept.id : undefined;
    return {
      ok: true, refs: [],
      says: `${pattern.said}${notes.length ? ` ${notes.join(' ')}` : ''}${id ? ` [result ${id}]` : ''}`,
      data: { total: pattern.totalLoss, ...(pattern.sits ? { sits: pattern.sits } : {}), ...(pattern.worst ? { worst: pattern.worst } : {}), ...(pattern.less ? { less: pattern.less } : {}), ...(pattern.trend ? { trend: pattern.trend } : {}), ...(id ? { resultId: id } : {}) },
    };
  },
};
