import type { ChartSpec, Series } from './outputs';

// Only replace the picture when PowerPoint can reproduce the plot in full.
// Keep annotations, omissions and comparisons on their original chart.
export function editableBars(spec: ChartSpec, series: Series) {
  if ((spec.type !== 'bar' && spec.type !== 'column') || spec.target != null ||
      spec.note || spec.xLabel || spec.yLabel || spec.percent || spec.compareResultId ||
      series.panels || series.compare || series.notes.length || series.scopeNotes?.length ||
      series.unit === '%' || series.measure.length > 34 || spec.title.length > 45) return;
  const { labels, values } = series;
  if (!labels.length || labels.length > 4 || labels.length !== values.length ||
      new Set(labels).size !== labels.length || labels.some(s => !s.trim() || /[\r\n]/.test(s) ||
        s.length > (spec.type === 'bar' ? 16 : 11))) return;
  if (!values.every((n): n is number => n !== null && Number.isFinite(n) && n >= 0 &&
    n <= 999999 && Number(n.toFixed(2)) === n) || !values.some(n => n > 0)) return;
  const rows = labels.map((label, idx) => ({label, value: values[idx]}));
  // PowerPoint puts the first horizontal bar at the bottom.
  if (spec.type === 'bar') rows.reverse();
  return {
    data: { name: series.measure, labels: rows.map(r => r.label), values: rows.map(r => r.value) },
    direction: spec.type === 'bar' ? 'bar' : 'col',
    format: values.some(n => !Number.isInteger(n)) ? '#,##0.00' : '#,##0',
  };
}
