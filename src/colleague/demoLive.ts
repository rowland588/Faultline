import type { Chart, ConvReport, DataResult } from '../lib/data/outputs';
import { demoStops, entries, minutes, period, ranked, stamp } from './roomDemo';

const source = { kind: 'dataset' as const, id: 'stops:room-demo', name: 'Demo packing stop log' };

function table(id: string, title: string, rows: ReturnType<typeof entries>): DataResult {
  return {
    id,
    title,
    at: 0,
    source,
    query: { groupBy: ['when', 'machine', 'loss'], measures: [{ op: 'sum', column: 'minutes' }] },
    result: {
      sheet: 'Demo stop log',
      rowsScanned: demoStops.length,
      rowsMatched: rows.length,
      groupBy: ['When', 'Machine', 'Loss'],
      measures: ['Minutes'],
      totals: [rows.reduce((sum, row) => sum + minutes(row), 0)],
      groupsTotal: rows.length,
      groups: rows.map((row) => ({
        key: [stamp(row) + ' UTC', row.asset, row.category],
        values: [minutes(row)],
        rows: 1,
        refs: [row.id],
      })),
      notes: ['Fictional demo records. The minutes say where the time sits, not why.'],
      skipped: [],
    },
  };
}

export const stopLog = () => table('demo-stop-log', 'Packing stop log · ' + period, [...demoStops]);
export const evidenceLog = (category: string) => table('demo-evidence-' + category, category + ' · the records behind the total', entries(category));

export function lossView() {
  const result: DataResult = {
    id: 'demo-loss-minutes',
    title: 'Recorded downtime',
    at: 0,
    source,
    query: { groupBy: ['loss'], measures: [{ op: 'sum', column: 'minutes' }] },
    result: {
      sheet: 'Demo stop log',
      rowsScanned: demoStops.length,
      rowsMatched: demoStops.length,
      groupBy: ['Loss'],
      measures: ['Minutes'],
      totals: [ranked.totalMins],
      groupsTotal: ranked.rows.length,
      groups: ranked.rows.map((row) => ({
        key: [row.category],
        values: [row.mins],
        rows: row.events,
        refs: entries(row.category).map((stop) => stop.id),
      })),
      notes: [],
      skipped: [],
    },
  };
  const chart: Chart = {
    id: 'demo-loss-ranking',
    at: 0,
    versions: [{ resultId: result.id, type: 'column', measure: 0, title: 'Recorded downtime by loss', unit: 'min', yLabel: 'Minutes' }],
  };
  return { chart, results: new Map([[result.id, result]]) };
}

export function capacityView() {
  const machines = [
    { name: 'Filler', rate: 3600 / 4 },
    { name: 'Bagger', rate: 3600 / 6 },
    { name: 'Labeller', rate: 3600 / 5 },
  ];
  const result: DataResult = {
    id: 'demo-capacity',
    title: 'Theoretical rate, same pack',
    at: 0,
    source: { kind: 'dataset', id: 'demo-rates', name: 'Demo cycle times' },
    query: { groupBy: ['machine'], measures: [{ op: 'max', column: 'rate' }] },
    result: {
      sheet: 'Demo rates',
      rowsScanned: machines.length,
      rowsMatched: machines.length,
      groupBy: ['Machine'],
      measures: ['Packs an hour'],
      totals: [Math.max(...machines.map((m) => m.rate))],
      groupsTotal: machines.length,
      groups: machines.map((m) => ({ key: [m.name], values: [m.rate], rows: 1, refs: [m.name] })),
      notes: ['Theoretical rate from the cycle time. The lowest is a candidate to watch, not a proved constraint.'],
      skipped: [],
    },
  };
  const chart: Chart = {
    id: 'demo-capacity-chart',
    at: 0,
    versions: [{ resultId: result.id, type: 'column', measure: 0, title: 'Theoretical packs an hour', unit: '/h', yLabel: 'Packs an hour' }],
  };
  return { chart, results: new Map([[result.id, result]]) };
}

export function handoverView(category: string): { report: ConvReport; results: Map<string, DataResult>; charts: Map<string, Chart> } {
  const { chart, results } = lossView();
  const group = ranked.rows.find((row) => row.category === category) ?? ranked.rows[0];
  const lead = entries(group.category)[0];
  const report: ConvReport = {
    id: 'demo-handover-' + group.category,
    title: 'Shift handover · ' + group.category,
    form: 'report',
    version: 1,
    at: 0,
    updated: 0,
    sourceNote: 'Demo data · ' + period,
    sections: [
      {
        id: 'finding',
        kind: 'finding',
        heading: 'Where the time sits',
        text: group.category + ' accounts for ' + group.mins + ' measured minutes. The longest stop was ' + minutes(lead) + ' minutes on the ' + lead.asset.toLowerCase() + '. The log does not say why.',
        evidence: ['demo-loss-minutes'],
      },
      { id: 'ranking', kind: 'chart', heading: 'Recorded downtime', chartId: chart.id },
      {
        id: 'next',
        kind: 'recommendation',
        heading: 'Next shift',
        text: 'Observe the next ' + group.category.toLowerCase() + ' stop on the ' + lead.asset.toLowerCase() + ' and record the conditions.',
        by: 'luna',
      },
    ],
  };
  return { report, results, charts: new Map([[chart.id, chart]]) };
}

export function projectView(category: string): ConvReport {
  const group = ranked.rows.find((row) => row.category === category) ?? ranked.rows[0];
  const lead = entries(group.category)[0];
  return {
    id: 'demo-project-' + group.category,
    title: 'Line recovery · ' + lead.asset,
    form: 'report',
    version: 1,
    at: 0,
    updated: 0,
    sourceNote: 'How the project would hold this demo finding.',
    sections: [
      { id: 'finding', kind: 'finding', heading: 'Loss Engine', text: group.category + ' · ' + group.mins + ' measured minutes. Where the time sits.', evidence: ['demo-loss-minutes'] },
      { id: 'action', kind: 'recommendation', heading: 'Action for Priya · packing line', text: 'Observe the next stop at the ' + lead.asset.toLowerCase() + '.', by: 'luna' },
      { id: 'readback', kind: 'text', heading: 'Who owns the open actions on this line?', text: 'Example after confirmation: Observe the next stop at the ' + lead.asset.toLowerCase() + ' — Priya.' },
      { id: 'check', kind: 'recommendation', heading: 'Check', text: 'Compare the next week on the same basis.', by: 'luna' },
    ],
  };
}

export function followView(category: string): ConvReport {
  const group = ranked.rows.find((row) => row.category === category) ?? ranked.rows[0];
  return {
    id: 'demo-follow-' + group.category,
    title: 'Watch ' + group.category.toLowerCase() + ' minutes',
    form: 'report',
    version: 1,
    at: 0,
    updated: 0,
    sourceNote: 'A rule for the next reading. Not a new conclusion.',
    sections: [
      { id: 'rule', kind: 'recommendation', heading: 'Each week', text: 'Read ' + group.category.toLowerCase() + ' minutes from the packing stop log and compare them with the ' + group.mins + ' minute baseline from this demo week.', by: 'luna' },
    ],
  };
}
