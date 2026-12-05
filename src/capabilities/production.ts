/* WHY WE MISSED TARGET — Luna's one capability over the business's own production data (11 November, docs/DATA-CONNECTIONS.md §4).
 *
 *   production_gap   read   made against target by line, day and shift, the shortfalls largest first, the downtime by the system's own
 *                           reasons, and the gap in units and in money through the one cost model — every figure worked by
 *                           lib/production/production over the rows the business's system sent (how known: system), each missing
 *                           input named, never estimated. Finer questions go through query_data on the `production:` source.
 * The rows are what the device holds — synced under the line's own row-level security, so it never reads more than the person may. */
import { activeClientNow } from '../lib/activeClient';
import { customerKey } from '../lib/customers';
import { listWorkspaces } from '../db/workspaces';
import { listConnections, listProduction } from '../db/production';
import type { DataConnectionRow } from '../db/rows';
import { gapSaid, readGap } from '../lib/production/production';
import { anyone } from './access';
import { checkObject, ID } from './check';
import { lineRef } from './util';
import type { CapResult, Capability } from './types';

const DAY = { kind: 'string' as const, label: 'a day', max: 10, pattern: /^\d{4}-\d{2}-\d{2}$/, patternSays: 'A day is written YYYY-MM-DD.' };

interface GapIn { site?: string; customer?: string; lineId?: string; from?: string; to?: string }

/** A current-data question must not quietly treat the newest stored row as current. */
export function productionFreshness(latest: string, conns: readonly DataConnectionRow[], now = Date.now()): { says: string; ageDays: number | null; failing: number } {
  const at = Date.parse(`${latest}T00:00:00Z`);
  const ageDays = latest && Number.isFinite(at) ? Math.max(0, Math.floor((now - at) / 86_400_000)) : null;
  const failing = conns.filter(c => c.status === 'active' && !!c.lastError).length;
  const notes = [
    ...(ageDays !== null && ageDays > 7 ? [`The newest recorded production day is ${ageDays} days old; check whether the system has sent newer data.`] : []),
    ...(failing ? [`${failing} active data connection${failing === 1 ? ' is' : 's are'} failing; check Data connections before treating this as the full current picture.`] : []),
  ];
  return { says: notes.join(' '), ageDays, failing };
}

export const productionGap: Capability = {
  name: 'production_gap', title: 'Why we missed target', kind: 'read',
  validate: raw => {
    const c = checkObject(raw ?? {}, { lineId: ID('the line'), site: { kind: 'string', label: 'the site', max: 120 }, customer: { kind: 'string', label: 'the customer', max: 120 }, from: DAY, to: DAY });
    if (c.ok && c.input.from && c.input.to && c.input.from > c.input.to) return { ok: false, why: 'from comes after to.' };
    return c;
  },
  allowed: anyone,
  async run(_ctx, input: GapIn): Promise<CapResult> {
    const [allLines, allConnections] = await Promise.all([listWorkspaces(), listConnections()]);
    let lines = allLines;
    if (input.site || input.customer) {
      const customer = input.customer || (await activeClientNow()).client;
      lines = lines.filter(w => (!customer || customerKey(w.clientName ?? '') === customerKey(customer)) &&
        (!input.site || customerKey(w.siteName ?? '') === customerKey(input.site)));
      if (!lines.length) return { ok: false, why: 'No matching lines have that customer and site recorded. Check the site name or choose the relevant lines.' };
      if (!customer && new Set(lines.map(w => customerKey(w.clientName ?? ''))).size > 1) return { ok: false, why: 'More than one customer has this site name. Which customer do you mean?' };
    }
    const line = input.lineId ? lines.find(l => l.id === input.lineId) : undefined;
    if (input.lineId && !line) return { ok: false, why: 'There is no line with that id on this device — find it first.' };
    const scoped = Boolean(line || input.site || input.customer);
    const ids = new Set(line ? [line.id] : lines.map(w => w.id));
    const rows = line ? await listProduction(line.id) : scoped
      ? (await Promise.all(lines.map(w => listProduction(w.id)))).flat() : await listProduction();
    const usedConnections = new Set(rows.map(r => r.connectionId));
    const conns = scoped ? allConnections.filter(c => usedConnections.has(c.id) || (c.workspaceId && ids.has(c.workspaceId)) || Object.values(c.lineMap ?? {}).some(id => ids.has(id))) : allConnections;
    if (!rows.length) {
      const health = productionFreshness('', conns);
      return { ok: true, refs: line ? [lineRef(line)] : [], says: `No production data from a connected system${line ? ` on ${line.name}` : ''} on this device. ${conns.length ? `There ${conns.length === 1 ? 'is a connection' : `are ${conns.length} connections`} (${conns.map(c => `“${c.name}”`).join(', ')}) with nothing received yet` : 'No data connection is set up'} — Set up › Data connections. ${health.says} Never answer a target question from anything else as if it were the system’s.`, data: { rows: 0, freshness: health } };
    }
    /* no day given: the latest day the system sent — "yesterday" is said by Luna as its date */
    const latest = rows.reduce((m, r) => (r.day > m ? r.day : m), '');
    const from = input.from ?? input.to ?? latest, to = input.to ?? input.from ?? latest;
    const g = readGap(rows, lines, conns, from, to);
    const freshness = productionFreshness(latest, conns, _ctx.now);
    return {
      ok: true, says: `${gapSaid(g)}${input.from || input.to ? '' : ` (No day was given: the latest day the system has sent, ${latest}.)`} ${!input.from && !input.to && freshness.ageDays !== null && freshness.ageDays > 7 ? freshness.says : freshness.failing ? `${freshness.failing} active data connection${freshness.failing === 1 ? ' is' : 's are'} failing; check Data connections.` : ''} How known: system. Finer questions: query_data on ${scoped ? [...ids].map(id => 'production:' + id).join(', ') : 'production:all'}.`,
      refs: [...(line ? [lineRef(line)] : g.lines.map(l => lines.find(w => w.id === l.lineId)).filter((w): w is NonNullable<typeof w> => !!w).slice(0, 4).map(lineRef)), { kind: 'page', id: 'data-connections', label: 'Data connections', href: '/factory/data' }],
      data: { ...(input.site ? { site: input.site, scopedLines: lines.map(w => w.id) } : {}), from: g.from, to: g.to, totals: g.totals, lines: g.lines, shortRows: g.shortRows.slice(0, 20), reasons: g.reasons, sources: g.sources, notSent: g.notSent, freshness, howKnown: 'system' },
    };
  },
};

export const PRODUCTION: readonly Capability[] = [productionGap];
