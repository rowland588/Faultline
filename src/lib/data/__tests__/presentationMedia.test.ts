import { describe, expect, it } from 'vitest';
import { processSteps, checkSection, type ChartSpec, type Series } from '../outputs';
import { chartMedia, processMedia, stationSvg } from '../presentationMedia';

const spec: ChartSpec = { title: 'Output', resultId: 'r', type: 'line', measure: 0 };
const series: Series = { labels: ['A', 'B', 'C'], values: [2, null, -1], notes: [], unit: 'kg', total: 1, measure: 'Output', finding: 'Lower at C', mark: 0 };

describe('illustrated presentations', () => {
  it('numbers each source step once while retaining measurements and source references', () => {
    expect(processSteps('1. Check sample (p.1)\n2. Record result (p.2)')).toEqual(['Check sample (p.1)', 'Record result (p.2)']);
    expect(processSteps('1.5 kg first\n2.5 kg second')).toEqual(['1.5 kg first','2.5 kg second']);
    expect(processSteps('3. Check sample\n4. Record result')).toEqual(['3. Check sample','4. Record result']);
  });
  it('plots separate trend segments across missing readings and labels the endpoints exactly', () => {
    const media = chartMedia(spec, series);
    expect(media).toMatch(/class="lm-trace" d="M[^"]+M[^"]+"/);
    expect(media).toContain('-1 kg');
    expect(chartMedia(spec, { ...series, values: [null, null, -1] })).toBeUndefined();
    const compared = chartMedia({ ...spec, compareLabel: 'Previous week', target: -4, targetLabel: 'Minimum' }, { ...series, compare: [null, -8, 0] });
    expect(compared).toContain('lm-compare-trace');
    expect(compared).toContain('Previous week · Not recorded');
    expect(compared).toContain('Previous week · 0 kg');
    expect(compared).toContain('Minimum · -4 kg');
  });
  it('escapes source names and process wording and preserves repeated operations', () => {
    expect(chartMedia({ ...spec, title: '<img>' }, series)).toContain('&lt;img&gt;');
    const flow = processMedia('Receive cartons\nCheck <seal>\nReceive cartons');
    expect(flow.match(/<strong>Receive cartons<\/strong>/g)).toHaveLength(2);
    expect(flow).toContain('Check &lt;seal&gt;');
    expect(stationSvg('Dispatch cartons')).toBe(stationSvg('Ship orders'));
    expect(stationSvg('Receive cartons')).not.toBe(stationSvg('Pack cartons'));
  });
  it('rejects incomplete sequences and keeps unsupported numerical claims flagged', () => {
    const section = { id: 's', kind: 'process' as const, heading: 'Packing', text: 'Check cartons' };
    expect(checkSection(section, new Map(), new Map()).ok).toBe(false);
    const out = checkSection({ ...section, text: 'Check cartons\nStore for 480 minutes' }, new Map(), new Map());
    expect(out.ok && out.s.unbacked).toContain('480');
  });
});
