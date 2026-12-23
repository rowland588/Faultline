import type { ConvReport } from './outputs';

// Store a previous deck with its conversation, outside the set of current reports.
// Never rebuild an earlier chart, study picture or photo from today's source.
export function selfContainedDeck(report: ConvReport) {
  return report.form === 'presentation' && !report.delivery && !report.cover && !report.look &&
    report.sections.length > 0 && report.sections.every(s =>
      ['text', 'summary', 'process', 'recommendation'].includes(s.kind) &&
      !s.chartId && !s.resultId && !s.evidence?.length && !s.studyId && !s.picture &&
      !s.photos?.length && !s.drawing);
}

export function earlierDecks(facts: unknown): ConvReport[] {
  const saved = (facts as { earlierDecks?: ConvReport[] } | undefined)?.earlierDecks;
  return Array.isArray(saved) ? saved : [];
}

export function retainDecks(facts: unknown, before: ConvReport[], after?: ConvReport[]) {
  if (!after) return {};
  const saved = earlierDecks(facts);
  const copies: ConvReport[] = [];
  for (const deck of before) {
    if (!after.some(r => r.id === deck.id && r.version > deck.version) || !selfContainedDeck(deck) ||
        saved.some(r => r.id === deck.id && r.version === deck.version)) continue;
    const {id, title, form, sections, at, updated, version, sourceNote, purpose, derivedFrom} = deck;
    copies.push({id, title, form, sections, at, updated, version, sourceNote, purpose, derivedFrom});
  }
  if (!copies.length) return {};
  const history = [...saved, ...copies];
  // Bound additional sync payload without evicting any previous copies.
  return JSON.stringify(history).length <= 250_000 ? { earlierDecks: history } : {};
}
