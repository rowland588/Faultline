/* The control chart's picture — the same SVG on the study page and on a slide.
   Limits come from chartFigures. This file only places them. */
import type { AgreedChart } from '../../lib/study';
import type { ChartFigures } from './chart';

const W = 640, H = 230, MH = 90, P = { l: 12, r: 112, t: 14, b: 22 };
const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const n = (v: number) => Math.round(v * 100) / 100;

const STYLE = `<style>
.ie-ucl{stroke:#3d4756;stroke-width:1.5;stroke-dasharray:3 3;fill:none}
.ie-ucl.is-prov{stroke:#6b7480}
.ie-lim{stroke:#b42318;stroke-width:1.5;fill:none}
.ie-lim2{stroke:#6b7480;stroke-width:1.6;fill:none}
.ie-nom{stroke:#13191d;stroke-width:1.4;fill:none}
.ie-mean{stroke:#3d4756;stroke-width:1.6;stroke-dasharray:7 5;fill:none}
.ie-dot{fill:#13191d}.ie-dot.is-out{fill:#b42318}.ie-dot.is-short{fill:#6b7480}
.ie-dot.z-green{fill:#3f7a2a}.ie-dot.z-amber{fill:#8a5a00}.ie-dot.z-red{fill:#b42318}
.ie-flag{fill:none;stroke:#8a5a00;stroke-width:2.2}
.ie-ewma{stroke:#2359bb;stroke-width:2;fill:none;opacity:.8}
.ie-bound{stroke:#9aa4b2;stroke-dasharray:2 3}
.ie-lw,.ie-hx{font-size:11px;fill:#3d4756}
.ie-bar{fill:#2359bb;opacity:.75}.ie-bar.is-out{fill:#b42318;opacity:1}
.ie-cum{fill:none;stroke:#2359bb;stroke-width:2}.ie-cum.is-low{stroke:#3d4756;stroke-dasharray:4 3}
.z-green{fill:#3f7a2a;opacity:.16}.z-amber{fill:#8a5a00;opacity:.16}.z-red{fill:#b42318;opacity:.16}
</style>`;

/** The individuals, range and CUSUM pictures. `alone` paints the colours in, for a slide or a download. */
export function controlChartSvg(f: ChartFigures, a: AgreedChart, said: string, alone = false): string {
  const pts = f.points;
  if (!pts.length) return '';
  const dp = f.dp;
  const slots = Math.max(pts.length, 20, 2);
  const x = (i: number) => n(P.l + (i / (slots - 1)) * (W - P.l - P.r));
  const ys = [...pts.map(p => p.y), ...(f.lcl !== undefined ? [f.lcl] : []), ...(f.ucl !== undefined ? [f.ucl] : []), ...(f.centre !== undefined ? [f.centre] : []),
    ...(f.pre ? [f.pre.nominal - f.pre.t * 1.15, f.pre.nominal + f.pre.t * 1.15] : [])];
  let lo = Math.min(...ys), hi = Math.max(...ys);
  const span = Math.max(hi - lo, Math.abs(hi) * 0.002, 1e-6);
  lo -= span * 0.1; hi += span * 0.1;
  const y = (v: number) => n(P.t + (1 - (v - lo) / (hi - lo)) * (H - P.t - P.b));
  const inside = (v: number) => v >= lo && v <= hi;
  const drawn: { v: number; cls: string; label: string }[] = [];
  if (!f.pre && a.lower !== undefined && inside(a.lower)) drawn.push({ v: a.lower, cls: 'ie-lim2', label: `spec ${a.lower}` });
  if (!f.pre && a.upper !== undefined && inside(a.upper)) drawn.push({ v: a.upper, cls: 'ie-lim2', label: `spec ${a.upper}` });
  if (a.target !== undefined && !f.shortRun && inside(a.target)) drawn.push({ v: a.target, cls: 'ie-nom', label: `target ${a.target}` });
  if (f.ucl !== undefined) drawn.push({ v: f.ucl, cls: 'ie-ucl' + (f.provisional ? ' is-prov' : ''), label: `UCL ${f.ucl.toFixed(dp + 1)}` });
  if (f.lcl !== undefined) drawn.push({ v: f.lcl, cls: 'ie-ucl' + (f.provisional ? ' is-prov' : ''), label: `LCL ${f.lcl.toFixed(dp + 1)}` });
  if (f.centre !== undefined && !f.pre) drawn.push({ v: f.centre, cls: 'ie-mean', label: `centre ${f.centre.toFixed(dp + 1)}` });
  const placed = [...drawn].sort((p, q) => y(p.v) - y(q.v)).reduce<{ cls: string; label: string; v: number; ty: number }[]>((acc, d) => {
    const ty = acc.length ? Math.max(y(d.v) + 5, acc[acc.length - 1].ty + 19) : y(d.v) + 5;
    acc.push({ ...d, ty });
    return acc;
  }, []);
  const sr = f.shortRun;
  let body = '';
  if (f.pre) {
    const zone = (top: number, bottom: number, cls: string) => `<rect class="${cls}" x="${P.l}" width="${W - P.l - P.r}" y="${y(top)}" height="${n(y(bottom) - y(top))}"/>`;
    const t = f.pre.t, nom = f.pre.nominal;
    body += `<g class="ie-ch-zones">${zone(nom + t * 1.15, nom + t, 'z-red')}${zone(nom + t, nom + t / 2, 'z-amber')}${zone(nom + t / 2, nom - t / 2, 'z-green')}${zone(nom - t / 2, nom - t, 'z-amber')}${zone(nom - t, nom - t * 1.15, 'z-red')}</g>`;
  }
  body += placed.map(d => `<g><line class="${d.cls}" x1="${P.l}" x2="${W - P.r}" y1="${y(d.v)}" y2="${y(d.v)}"/><text class="ie-lw" x="${W - P.r + 8}" y="${n(d.ty)}">${esc(d.label)}</text></g>`).join('');
  if (f.ewma) body += `<polyline class="ie-ewma" fill="none" points="${f.ewma.z.map((v, i) => `${x(i)},${y(v)}`).join(' ')}"/>`;
  if (sr) body += sr.boundaries.map(b => `<g><line class="ie-bound" x1="${n((x(b - 2) + x(b - 1)) / 2)}" x2="${n((x(b - 2) + x(b - 1)) / 2)}" y1="${P.t}" y2="${H - P.b}"/><text class="ie-hx" x="${n((x(b - 2) + x(b - 1)) / 2 + 4)}" y="${P.t + 8}">${esc(pts[b - 1]?.product ?? '')}</text></g>`).join('');
  body += pts.map((p, i) => `<g data-point="${p.no}" data-state="${p.state}">${p.state === 'signal' ? `<circle class="ie-flag" cx="${x(i)}" cy="${y(p.y)}" r="10"/>` : ''}<circle class="ie-dot${p.state === 'beyond' ? ' is-out' : ''}${p.short ? ' is-short' : ''}${p.zone ? ` z-${p.zone}` : ''}" cx="${x(i)}" cy="${y(p.y)}" r="6"/>${p.note ? `<text class="ie-hx" x="${x(i)}" y="${H - 6}" text-anchor="middle">${esc(p.note)}</text>` : ''}</g>`).join('');
  const chart = `<svg class="ie-dots ie-ch" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(said)}">${alone ? STYLE : ''}${body}</svg>`;
  return chart + spreadSvg(f, slots, alone) + cusumSvg(f, a.unit, slots, alone);
}

function spreadSvg(f: ChartFigures, slots: number, alone: boolean): string {
  if (f.spreadUcl === undefined || !f.points.some(p => p.spread !== undefined)) return '';
  const vs = f.points.map(p => p.spread).filter((v): v is number => v !== undefined);
  const top = Math.max(f.spreadUcl ?? 0, ...vs) * 1.15 || 1;
  const x = (i: number) => n(P.l + (i / (slots - 1)) * (W - P.l - P.r));
  const bw = Math.max(3, (W - P.l - P.r) / slots - 4);
  const yy = (v: number) => n(14 + (1 - v / top) * (MH - 28));
  const word = f.kind === 'xmr' ? 'moving range' : f.m && f.m > 10 ? 'standard deviation' : 'range';
  const bars = f.points.map((p, i) => p.spread === undefined ? '' : `<rect class="ie-bar${f.spreadUcl !== undefined && p.spread > f.spreadUcl ? ' is-out' : ''}" x="${n(x(i) - bw / 2)}" width="${n(bw)}" y="${yy(p.spread)}" height="${n(MH - 14 - yy(p.spread))}"/>`).join('');
  const limit = `<g><line class="ie-ucl" x1="${P.l}" x2="${W - P.r}" y1="${yy(f.spreadUcl)}" y2="${yy(f.spreadUcl)}"/><text class="ie-lw" x="${W - P.r + 8}" y="${n(yy(f.spreadUcl) + 5)}">UCL ${f.spreadUcl.toFixed(f.dp + 1)}</text></g>`;
  return `<svg class="ie-dots ie-ch-spread" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${MH}" role="img" aria-label="${f.kind === 'xmr' ? 'The moving range' : 'The range within each subgroup'}">${alone ? STYLE : ''}<text class="ie-hx" x="${P.l}" y="10">${word}</text>${limit}${bars}</svg>`;
}

function cusumSvg(f: ChartFigures, unit: string | undefined, slots: number, alone: boolean): string {
  const c = f.cusum;
  if (!c) return '';
  const top = Math.max(c.h, ...c.plus, ...c.minus) * 1.15 || 1;
  const x = (i: number) => n(P.l + (i / (slots - 1)) * (W - P.l - P.r));
  const yy = (v: number) => n(14 + (1 - v / top) * (MH - 28));
  const label = c.signal !== undefined ? `CUSUM: signalled at ${c.signal}, since about ${c.since}` : 'CUSUM: no drift found';
  return `<svg class="ie-dots ie-ch-cusum" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${MH}" role="img" aria-label="${esc(label)}">${alone ? STYLE : ''}<text class="ie-hx" x="${P.l}" y="10">CUSUM${unit ? ` (${esc(unit)})` : ''} — high side and low side against H</text><g><line class="ie-lim" x1="${P.l}" x2="${W - P.r}" y1="${yy(c.h)}" y2="${yy(c.h)}"/><text class="ie-lw" x="${W - P.r + 8}" y="${n(yy(c.h) + 5)}">H ${c.h.toFixed(f.dp + 1)}</text></g><polyline class="ie-cum" fill="none" points="${c.plus.map((v, i) => `${x(i)},${yy(v)}`).join(' ')}"/><polyline class="ie-cum is-low" fill="none" points="${c.minus.map((v, i) => `${x(i)},${yy(v)}`).join(' ')}"/>${c.signal !== undefined ? `<circle class="ie-flag" cx="${x(c.signal - 1)}" cy="${yy((c.side === 'above' ? c.plus : c.minus)[c.signal - 1] ?? 0)}" r="9"/>` : ''}${c.since !== undefined ? `<text class="ie-hx" x="${x(c.since - 1)}" y="${MH - 3}" text-anchor="middle">since</text>` : ''}</svg>`;
}
