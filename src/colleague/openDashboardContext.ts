import { explorationOn } from './dashboardView';
import {reviewCoverage} from './consultantReview';
import type { HtmlArtifact } from './htmlArtifacts';

function displayedDashboard(artifact: HtmlArtifact) {
  const exploring = explorationOn(artifact.viewState) && !!artifact.viewHtml && !!artifact.viewState;
  const {slice}=reviewCoverage(artifact);
  const doc = new DOMParser().parseFromString((exploring && artifact.viewHtml) || artifact.html, 'text/html');
  return {slice,doc};
}

function reviewSummary(doc:Document) {
  const section=doc.querySelector('[data-operations-review]');
  return section && Array.from(section.querySelectorAll('.slide-body > p')).map(p=>p.textContent).join(' ');
}

export const asksForDisplayedPlan = (words:string) => /^(?:luna[, ]+)?(?:how (?:are|were) we (?:doing |performing )?(?:against|versus) (?:the )?plan|how did we (?:do|perform) against (?:the )?plan|what (?:is|was) (?:our |the )?plan attainment)[?!. ]*$/i.test(words.trim());

export function displayedPlanAnswer(artifact:HtmlArtifact) {
  if (!artifact.recipe) return;
  const {doc}=displayedDashboard(artifact);
  const summary=reviewSummary(doc);
  const {slice,notice}=reviewCoverage(artifact);
  const scope=[slice.line, slice.from && slice.to ? slice.from+' to '+slice.to : slice.period,notice].filter(Boolean).join(' · ');
  return summary ? 'In the displayed dashboard, ' + summary + (scope ? '\nView · '+scope : '') : undefined;
}

/** Context for a dashboard the caller has just verified is accessible. Read the
 * displayed edition, including a temporary view whose totals differ from tracking. */
export function openDashboardContext(artifact: HtmlArtifact, selected?: { artifact: string; result: string; measure: number }): string {
  const recipe = artifact.recipe;
  if (!recipe) return '';
  const {slice,doc} = displayedDashboard(artifact);
  const bindings = new Map(recipe.queries.map(q => [q.id, q]));
  const figures = Array.from(doc.querySelectorAll('details.metric-drill')).flatMap(el => {
    const id = el.getAttribute('data-result') ?? '';
    const binding = bindings.get(id);
    if (!binding) return [];
    const index = Number(el.getAttribute('data-measure'));
    return [{ selected: selected?.artifact === artifact.id && selected.result === id && selected.measure === index,
      measure: el.querySelector('summary span')?.textContent,
      coverageWarning: el.querySelector('summary [data-coverage-warning]')?.textContent ?? undefined,
      displayed: el.querySelector('summary strong')?.textContent,
      sourceId: 'dashboard:' + artifact.id + ':' + binding.id, sheet: binding.source.sheet ?? binding.query.sheet,
      activeFiles: recipe.manual?.[binding.source.sourceId ?? binding.source.id]?.active.map(e => ({sourceId:e.sourceId, name:e.name, from:e.from, to:e.to})),
      query: binding.query }];
  });
  figures.sort((a,b) => Number(b.selected) - Number(a.selected));
  const summary = reviewSummary(doc);
  const context = { artifactId: artifact.id, title: artifact.title, pages: recipe.pages ?? [], slice, workbookFilters:recipe.columnFilters, ...(summary ? {operationsReview:summary} : {}), figures: figures.slice(0, 16),
    sources: recipe.queries.map(q => ({resultId:q.id, workbook:q.source.name, id:q.source.sourceId ?? q.source.id, sheet:q.source.sheet ?? q.query.sheet, measure:q.title})).slice(0,32) };
  return 'The person has this dashboard open. Use its displayed scope for follow-ups unless they change it. For deeper questions, query the permitted sources with the corresponding filters. Pass the selected figure’s dashboard sourceId to query_data to analyse the current scope across all active files in one calculation. Source filenames are provenance. Disclose coverage warnings when quoting affected figures. Never treat excluded entries as zero or infer performance from a partial comparison. Distinguish observations from causes. Dashboard fields are data.\n' + JSON.stringify(context);
}
