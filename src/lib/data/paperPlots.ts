type Grid = { x: string; y: string; control: boolean };
type Table = { headings: string[]; rows: string[][] };

// A chart is part of the saved document. Both renderers use the same axes,
// and neither draws fictitious data or substitutes specifications for limits.
export function paperPlots(heading: string, table?: Table | false): Grid[] {
  if (!table || !table.rows.length || !table.rows.every((row) => row.every((c) => /^_+$/.test(c)))) return [];
  const [order, x, y] = table.headings;
  const grid = (label: string) => ({ x: order, y: label, control: true });
  if (!order || !x || !y) return [];
  switch (heading) {
    case 'Plot · Individuals and moving range':
      return [grid(x), grid('Moving range')];
    case 'Plot · Average and range':
      return [grid('Subgroup mean'), grid('Range')];
    case 'Plot · Average and standard deviation':
      return [grid('Subgroup mean'), grid('Standard deviation')];
    case 'Plot · Fraction nonconforming':
      return [grid('Fraction nonconforming (p)')];
    case 'Plot · Defects per unit':
      return [grid('Defects per unit (u)')];
    case 'Plot · Matched observations':
      return [
        { x: order, y: x, control: false },
        { x: order, y, control: false },
        { x, y, control: false },
      ];
    default:
      return [];
  }
}
export const limitsNote = 'Approved baseline only     LCL ______    CL ______    UCL ______';
export function paperPlotsHtml(plots: Grid[], escape: (s: string) => string) {
  return plots
    .map(
      (p) =>
        '<figure style="break-inside:avoid"><figcaption><b>' +
        escape(p.y) +
        '</b>' +
        (p.control ? ' · ' + limitsNote : '') +
        '</figcaption><svg role="img" aria-label="' +
        escape(p.y + ' by ' + p.x) +
        '" viewBox="0 0 520 176" style="width:100%"><defs></defs><path fill="none" stroke="#99afc0" d="' +
        Array.from({ length: 17 }, (_, i) => 'M' + (32 + i * 30) + ' 8v160').join(' ') +
        Array.from({ length: 9 }, (_, i) => ' M32 ' + (8 + i * 20) + 'h480').join('') +
        '"/></svg><div style="text-align:center">' +
        escape(p.x) +
        '</div></figure>',
    )
    .join('');
}
