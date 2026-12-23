import { chartNow, type Chart, type ConvReport, type DataResult } from './outputs';

interface Inputs { charts: Chart[]; results: DataResult[] }
type Edition = ConvReport & { frozen?: Inputs };

function supported(report: ConvReport) {
  return report.form === 'presentation' && !report.delivery && !report.cover && !report.look &&
    report.sections.length > 0 && report.sections.every(s =>
      !s.studyId && !s.picture && !s.photos?.length && !s.drawing);
}

// Prose edits can be targeted without resolving any data.
export function selfContainedDeck(report: ConvReport) {
  return supported(report) && report.sections.every(s =>
    ['text', 'summary', 'process', 'recommendation'].includes(s.kind) &&
    !s.chartId && !s.resultId && !s.evidence?.length);
}

export function earlierDecks(facts: unknown): Edition[] {
  const saved = (facts as { earlierDecks?: Edition[] } | undefined)?.earlierDecks;
  return Array.isArray(saved) ? saved : [];
}

// Only the chart versions, queries and computed results belonging to this edition.
// Never look up a missing dependency in today's workbook or another conversation.
export function editionInputs(deck: Edition) {
  return {
    charts: new Map(deck.frozen?.charts.map(c => [c.id, c])),
    results: new Map(deck.frozen?.results.map(r => [r.id, r])),
  };
}

function snapshot(deck: ConvReport, inputs?: Inputs): Edition | undefined {
  if (!supported(deck)) return;
  const {id, title, form, sections, at, updated, version, sourceNote, purpose, derivedFrom} = deck;
  const copy = {id, title, form, sections, at, updated, version, sourceNote, purpose, derivedFrom};
  if (selfContainedDeck(deck)) return copy;
  if (!inputs) return;
  const charts = new Map<string, Chart>();
  const required = new Set<string>();
  for (const s of sections) {
    if (s.kind === 'chart' && !s.chartId || s.kind === 'table' && !s.resultId) return;
    if (s.chartId) {
      const chart = inputs.charts.find(c => c.id === s.chartId);
      if (!chart?.versions.length) return;
      const spec = chartNow(chart);
      const ids = [spec.resultId, ...(spec.compareResultId ? [spec.compareResultId] : [])];
      if (ids.length !== s.evidence?.length || !ids.every((key,i) => key === s.evidence?.[i])) return;
      charts.set(chart.id, chart);
    }
    if (s.resultId) required.add(s.resultId);
    for (const key of s.evidence ?? []) required.add(key);
  }
  const results = inputs.results.filter(r => required.has(r.id));
  if (!required.size || results.length !== required.size) return;
  return { ...copy, frozen:{charts:[...charts.values()], results} };
}

// A chart refinement can be committed before the report edit. Protect the
// old chart and results before that first change, including rolling eviction.
export function retainDecks(facts: unknown, before: ConvReport[], after?: ConvReport[],
  inputs?: Inputs, changes?: Partial<Inputs>) {
  const saved = earlierDecks(facts);
  const copies: Edition[] = [];
  for (const deck of before) {
    if (deck.form !== 'presentation' || saved.some(r => r.id === deck.id && r.version === deck.version)) continue;
    const revised = after?.some(r => r.id === deck.id && r.version > deck.version);
    const changing = inputs && changes && deck.sections.some(s => {
      const chart = s.chartId && inputs.charts.find(c => c.id === s.chartId);
      if (chart && changes.charts && !changes.charts.includes(chart)) return true;
      const next = changes.results;
      return next && s.evidence?.some(id => !next.some(r => r.id === id));
    });
    if (!revised && !changing) continue;
    const copy = snapshot(deck, inputs);
    if (copy) copies.push(structuredClone(copy));
  }
  if (!copies.length) return {};
  const history = [...saved, ...copies];
  // Bound additional sync payload without evicting previous copies.
  return JSON.stringify(history).length <= 250_000 ? { earlierDecks: history } : {};
}

export function reportInputs(report: ConvReport, data: {
  history: Edition[]; charts: ReadonlyMap<string, Chart>; results: ReadonlyMap<string, DataResult>;
}) {
  const pinned = data.history.find(d => d.id === report.id && d.version === report.version);
  return pinned ? editionInputs(pinned) : { charts: data.charts, results: data.results };
}

// A newer report using a revised chart must cite the results actually plotted.
export function alignEvidence(report: ConvReport, charts: Chart[]) {
  if (!supported(report)) return report;
  return { ...report, sections:report.sections.map(s => {
    if (s.kind !== 'chart' || !s.chartId) return s;
    const chart = charts.find(c => c.id === s.chartId);
    if (!chart?.versions.length) return s;
    const spec = chartNow(chart);
    return {...s,evidence:spec.compareResultId ? [spec.resultId,spec.compareResultId] : [spec.resultId]};
  }) };
}
