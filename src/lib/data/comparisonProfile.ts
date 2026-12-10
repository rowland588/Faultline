/** Mini-bars compare alternatives within one printed measure. Keep the original
 * words visible and omit the scale when the units or the meaning are uncertain. */
export function comparisonProfile(headings: readonly string[], row: readonly string[], peers: readonly string[][] = []): (number | null)[] | undefined {
  if (headings[0]?.trim().toLowerCase() !== 'measure' || headings.length !== row.length) return;
  if (/\b(?:id|code|date|year|serial|reference|identifier)\b/i.test(row[0])) return;
  // Embedded units in column headings take precedence over a bare numeric cell.
  const columnUnits = headings.slice(1).map(h => h.match(/\((%|£|€|\$|kg|g|mm|cm|min|minutes|s|sec|hours|units|ppm)\)\s*$/i)?.[1].toLowerCase());
  const parsed = row.slice(1).map((cell, i) => {
    if (/^(?:what it says|source|note|interpretation|comment|working)$/i.test(headings[i + 1].trim())) return null;
    const match = cell.trim().match(/^([£€$]?)\s*(\d{1,3}(?:,\d{3})+(?:\.\d+)?|\d+(?:\.\d+)?)\s*(%|kg|g|mm|cm|min|minutes|s|sec|hours|units|ppm)?$/i);
    if (!match) return undefined;
    const explicit = match[1] + (match[3] ?? '').toLowerCase();
    if (explicit && columnUnits[i] && explicit !== columnUnits[i]) return undefined;
    return {value: Number(match[2].replace(/,/g, '')), unit: explicit || columnUnits[i] || ''};
  });
  if (parsed.some(n => n === undefined)) return;
  const values = parsed.filter(n => n != null);
  if (values.length < 2 || values.some(n => n.unit !== values[0].unit)) return;
  // Cp and Cpk are dimensionless indices. A full-length bar must have the same
  // meaning at the divider and at packing, including when their maxima differ.
  const cp = headings.findIndex(h => /^cp$/i.test(h.trim()));
  const cpk = headings.findIndex(h => /^cpk$/i.test(h.trim()));
  const sameIndex = cp >= 1 && cpk >= 1;
  if (!values[0].unit && !sameIndex) {
    const categories = headings.slice(1).filter((_, i) => parsed[i] != null);
    if (!categories.every(h => /^(?:line|shift|site|cell|machine|week|day|station|area)\s+|^(?:actual|target|baseline|current|before|after|planned|observed|previous)$/i.test(h.trim()))) return;
  }
  const peerIndices = sameIndex ? peers.flatMap(r => [r[cp], r[cpk]])
    .filter(v => /^\d+(?:\.\d+)?$/.test(v?.trim())).map(Number) : [];
  const max = Math.max(...values.map(n => n.value), ...peerIndices);
  if (!Number.isFinite(max) || max <= 0) return;
  return [null, ...parsed.map(n => n ? n.value / max : null)];
}

export function comparisonScale(table: {headings: string[]; rows: string[][]}): string | undefined {
  if (!table.rows.some(row => comparisonProfile(table.headings, row))) return;
  const columns = table.headings.map(h => h.toLowerCase().trim());
  return columns.includes('cp') && columns.includes('cpk') ? 'Cp and Cpk share one scale across all stages, starting at zero.'
    : 'Bars start at zero and compare values within each measure.';
}
