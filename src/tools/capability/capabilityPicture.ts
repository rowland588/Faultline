/* The capability study's dots and histogram — the same SVG on the study page and on a slide.
   The figures and the limit lines come from sample. This file only places them. */
import type { AgreedReadings, StudyReading } from '../../lib/study';
import { sampleLines, type SampleFigures, type SampleSays } from './sample';

const DW = 600, DH = 230, PAD = { l: 10, r: 118, t: 16, b: 16 };
const HW = 600, HH = 190, HP = { l: 10, r: 10, t: 26, b: 34 };
const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const n = (v: number) => Math.round(v * 100) / 100;
const STYLE = `<style>
.ie-lim{stroke:#b42318;stroke-width:1.5;fill:none}
.ie-lim2{stroke:#6b7480;stroke-width:1.6;fill:none}
.ie-nom{stroke:#13191d;stroke-width:1.4;fill:none}
.ie-mean{stroke:#3d4756;stroke-width:1.6;stroke-dasharray:7 5;fill:none}
.ie-dot{fill:#13191d}.ie-dot.is-out{fill:#b42318}
.ie-flag{fill:none;stroke:#8a5a00;stroke-width:2.2}
.ie-lw,.ie-hx{font-size:11px;fill:#3d4756}
.ie-bar{fill:#2359bb;opacity:.55}.ie-bar.is-out{fill:#b42318;opacity:1}
.ie-bar-n{font-size:12px;font-weight:700;fill:#3d4756}
.ie-axis{stroke:#9aa4b2}
</style>`;

/** The dots between the limits, then the histogram. Empty when there is nothing to place. */
export function capabilityPictureSvg(f: SampleFigures, a: AgreedReadings, readings: StudyReading[], said: SampleSays, alone = false): string {
  const kept = readings.filter(r => !r.struck && typeof r.value === 'number');
  const lines = sampleLines(f, a).map(l => ({ v: l.v, label: l.label, cls: `ie-${l.kind}` }));
  const vs = [...kept.map(r => r.value as number), ...lines.map(l => l.v), ...(f.mean !== undefined ? [f.mean] : [])];
  if (!vs.length) return '';
  let lo = Math.min(...vs), hi = Math.max(...vs);
  const span = Math.max(hi - lo, Math.abs(hi) * 0.002, 1e-6);
  lo -= span * 0.12; hi += span * 0.12;
  const slots = Math.max(f.count, kept.length, 2);
  const x = (i: number) => n(PAD.l + (i / (slots - 1)) * (DW - PAD.l - PAD.r));
  const y = (v: number) => n(PAD.t + (1 - (v - lo) / (hi - lo)) * (DH - PAD.t - PAD.b));
  const outside = new Set(f.outside.map(o => o.id)), flagged = new Set(f.flagged);
  const dots = `<svg class="ie-dots" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${DW} ${DH}" role="img" aria-label="${esc(said.text)}">${alone ? STYLE : ''}${lines.map(l => `<g><line class="${l.cls}" x1="${PAD.l}" x2="${DW - PAD.r}" y1="${y(l.v)}" y2="${y(l.v)}"/><text class="ie-lw" x="${DW - PAD.r + 8}" y="${n(y(l.v) + 5)}">${esc(l.label)}</text></g>`).join('')}${f.mean !== undefined && kept.length > 1 ? `<g><line class="ie-mean" x1="${PAD.l}" x2="${DW - PAD.r}" y1="${y(f.mean)}" y2="${y(f.mean)}"/><text class="ie-lw" x="${DW - PAD.r + 8}" y="${n(y(f.mean) + 5)}">mean ${f.mean.toFixed(f.dp)}</text></g>` : ''}${kept.map((r, i) => `<g>${flagged.has(r.id) ? `<circle class="ie-flag" cx="${x(i)}" cy="${y(r.value as number)}" r="10"/>` : ''}<circle class="ie-dot${outside.has(r.id) ? ' is-out' : ''}" cx="${x(i)}" cy="${y(r.value as number)}" r="6"/></g>`).join('')}</svg>`;
  return dots + histSvg(f, a, lines, alone);
}

function histSvg(f: SampleFigures, a: AgreedReadings, lines: { v: number; label: string; cls: string }[], alone: boolean): string {
  const h = f.hist;
  if (!h || f.n < 2) return '';
  const lo = h.edges[0], hi = h.edges[h.edges.length - 1], top = Math.max(...h.counts, 1);
  const x = (v: number) => n(HP.l + ((v - lo) / (hi - lo || 1)) * (HW - HP.l - HP.r));
  const y = (c: number) => n(HH - HP.b - (c / top) * (HH - HP.t - HP.b));
  const dp = Math.max(f.dp, h.width < 1 ? Math.min(3, Math.ceil(-Math.log10(h.width))) : 0);
  const outs = h.out.filter(Boolean).length;
  const label = `How the ${f.n} readings spread: ${h.counts.length} bars ${lo.toFixed(dp)} to ${hi.toFixed(dp)}${outs ? `, ${outs} holding a reading outside` : ''}.`;
  const bars = h.counts.map((c, i) => `<g><rect class="ie-bar${h.out[i] ? ' is-out' : ''}" x="${n(x(h.edges[i]) + 1)}" width="${n(Math.max(1, x(h.edges[i + 1]) - x(h.edges[i]) - 2))}" y="${y(c)}" height="${n(HH - HP.b - y(c))}"/>${c > 0 ? `<text class="ie-bar-n" x="${n((x(h.edges[i]) + x(h.edges[i + 1])) / 2)}" y="${n(y(c) - 4)}" text-anchor="middle">${c}</text>` : ''}</g>`).join('');
  const marks = lines.map(l => {
    const at = x(l.v);
    const anchor = at > HW - 90 ? 'end' : at < 90 ? 'start' : 'middle';
    return `<g><line class="${l.cls}" x1="${at}" x2="${at}" y1="${HP.t - 6}" y2="${HH - HP.b}"/><text class="ie-lw" x="${at}" y="${HP.t - 10}" text-anchor="${anchor}">${esc(l.label)}</text></g>`;
  }).join('');
  return `<svg class="ie-hist" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${HW} ${HH}" role="img" aria-label="${esc(label)}">${alone ? STYLE : ''}${bars}<line class="ie-axis" x1="${HP.l}" x2="${HW - HP.r}" y1="${HH - HP.b}" y2="${HH - HP.b}"/>${marks}<text class="ie-hx" x="${HP.l}" y="${HH - 12}">${lo.toFixed(dp)}${a.unit ? ` ${esc(a.unit)}` : ''}</text><text class="ie-hx" x="${HW - HP.r}" y="${HH - 12}" text-anchor="end">${hi.toFixed(dp)}</text></svg>`;
}
