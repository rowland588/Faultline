/* THE DRAWINGS, BY CODE — the flow by floor with each problem at the stage it was seen, the cause-and-effect chain, and the stage strip.
 * Plain inline SVG in LUNA's colours (src/brand/identity.json): no fonts fetched, no scripts, no outside files, the same every time, at
 * the page's own width (lib/data/investigation/layout BODY_W). Pure. */
import type { ChainLink, Finding, Investigation, Severity, StageIcon } from './model';

export const esc = (s: string): string => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
/** LUNA's palette (src/brand/identity.json), and the colours a report adds: severity and the target. */
export const C = { ink: '#13294b', action: '#1b3f7a', accent: '#0b6b7d', accentSoft: '#d9eff1', highlight: '#a6e3ea', sky: '#4c9be0', canvas: '#eef6fb', soft: '#f1f7fb', line: '#d5e3ef', lineStrong: '#aec5d7', muted: '#486079', target: '#e8590c', targetSoft: '#fff1e8', amber: '#f59e0b', amberSoft: '#fff7e0' } as const;
export const SEVERITY_COLOUR: Record<Severity, string> = { high: '#d64545', medium: '#e08a1e', low: '#2f9e6e', open: '#7c5cd6' };
export const SEVERITY_SOFT: Record<Severity, string> = { high: '#fdecec', medium: '#fdf3e4', low: '#e6f5ee', open: '#f0ebfb' };
const DISPLAY = "LunaDisplay, Outfit, 'Outfit Variable', Inter, Arial, sans-serif";
const BODY = "LunaBody, Inter, 'Inter Variable', Arial, sans-serif";

/** Words broken into lines of at most n characters; the last kept line ends with … when cut. */
export function wrapWords(text: string, n: number, maxLines = 3): string[] {
  const out: string[] = []; let line = '';
  for (const w of text.split(/\s+/).filter(Boolean)) {
    if (!line) line = w;
    else if ((line + ' ' + w).length <= n) line += ' ' + w;
    else { out.push(line); line = w; }
  }
  if (line) out.push(line);
  if (out.length > maxLines) { const kept = out.slice(0, maxLines); kept[maxLines - 1] = kept[maxLines - 1].replace(/\s*\S*$/, '') + '…'; return kept; }
  return out;
}
const tspans = (lines: string[], x: number, y: number, lh: number) => lines.map((l, i) => '<tspan x="' + x + '" y="' + (y + i * lh) + '">' + esc(l) + '</tspan>').join('');

/** A stage's icon, drawn in a 64 × 64 box at (x, y). */
export function iconSvg(icon: StageIcon, x: number, y: number, colour: string = C.accent, scale = 1): string {
  const g = (body: string) => '<g transform="translate(' + x + ' ' + y + ')' + (scale !== 1 ? ' scale(' + scale + ')' : '') + '" fill="none" stroke="' + colour + '" stroke-width="2.6" stroke-linejoin="round" stroke-linecap="round">' + body + '</g>';
  switch (icon) {
    case 'sack': return g('<path d="M22 12h20l-4 8c8 4 12 12 12 22 0 8-6 12-18 12S14 50 14 42c0-10 4-18 12-22z"/><path d="M24 20h16"/><path d="M26 38h12M28 44h8"/>');
    case 'scale': return g('<rect x="10" y="40" width="44" height="12" rx="2"/><rect x="18" y="26" width="28" height="14" rx="2"/><path d="M24 33h16"/><path d="M8 22h48"/><path d="M32 22v4"/>');
    case 'mixer': return g('<path d="M14 30h36l-4 20H18z"/><path d="M32 10v20"/><path d="M20 10h24v6H20z"/><path d="M26 30c2 8 10 8 12 0"/><path d="M18 50l-2 6M46 50l2 6"/>');
    case 'divider': return g('<path d="M16 8h32l-8 14H24z"/><rect x="20" y="22" width="24" height="16" rx="2"/><path d="M6 46h52"/><circle cx="12" cy="52" r="4"/><circle cx="52" cy="52" r="4"/><rect x="26" y="40" width="10" height="6" rx="2"/><rect x="42" y="40" width="10" height="6" rx="2"/>');
    case 'prover': return g('<rect x="14" y="8" width="36" height="48" rx="3"/><path d="M14 20h36M14 32h36M14 44h36"/><path d="M44 12v4"/><path d="M8 26c2-3 2-5 0-8M56 26c-2-3-2-5 0-8"/>');
    case 'oven': return g('<rect x="8" y="12" width="48" height="40" rx="3"/><rect x="14" y="22" width="36" height="24" rx="2"/><path d="M14 18h6M26 18h6"/><path d="M26 40c0-4 3-5 3-9 3 3 6 6 6 9a4.5 4.5 0 0 1-9 0z"/>');
    case 'packing': return g('<path d="M10 22l22-10 22 10v26L32 58 10 48z"/><path d="M10 22l22 10 22-10"/><path d="M32 32v26"/><path d="M21 17l22 10"/>');
    case 'paper': return g('<path d="M16 8h24l10 10v38H16z"/><path d="M40 8v10h10"/><path d="M22 28h20M22 36h20M22 44h14"/>');
    default: return g('<circle cx="32" cy="32" r="12"/><path d="M32 10v8M32 46v8M10 32h8M46 32h8M17 17l6 6M41 41l6 6M17 47l6-6M41 23l6-6"/>');
  }
}
/** A round or square icon tile, as its own small SVG for HTML. */
export function iconTile(icon: StageIcon, size: number, fg: string = C.accent, bg: string = C.accentSoft, round = false): string {
  const r = round ? size / 2 : size * 0.26;
  return '<svg class="ico" width="' + size + '" height="' + size + '" viewBox="0 0 ' + size + ' ' + size + '"><rect width="' + size + '" height="' + size + '" rx="' + r + '" fill="' + bg + '"/>' + iconSvg(icon, size * 0.18, size * 0.18, fg, (size * 0.64) / 64) + '</svg>';
}
/** Small symbols for the pages: a target, a lightbulb for "what it means", a question for open, a warning. */
export function glyph(kind: 'target' | 'meaning' | 'open' | 'warn' | 'check' | 'quote', size = 22, colour: string = C.accent): string {
  const s = '<svg class="gly" width="' + size + '" height="' + size + '" viewBox="0 0 24 24" fill="none" stroke="' + colour + '" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">';
  switch (kind) {
    case 'target': return s + '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1.5" fill="' + colour + '"/></svg>';
    case 'meaning': return s + '<path d="M9 18h6M10 21h4"/><path d="M12 3a6 6 0 0 0-3.5 10.9c.6.5 1 1.2 1 2V16h5v-.1c0-.8.4-1.5 1-2A6 6 0 0 0 12 3z"/></svg>';
    case 'open': return s + '<circle cx="12" cy="12" r="9"/><path d="M9.5 9a2.5 2.5 0 1 1 3.5 2.3c-.6.3-1 .9-1 1.6V14"/><circle cx="12" cy="17" r=".8" fill="' + colour + '"/></svg>';
    case 'warn': return s + '<path d="M12 3l10 18H2z"/><path d="M12 10v5"/><circle cx="12" cy="18" r=".8" fill="' + colour + '"/></svg>';
    case 'check': return s + '<circle cx="12" cy="12" r="9"/><path d="M8 12.5l3 3 5-6"/></svg>';
    case 'quote': return '<svg class="gly" width="' + size + '" height="' + size + '" viewBox="0 0 24 24" fill="' + colour + '"><path d="M4 18c0-5 2-9 6-11l1 2c-2 1.4-3 3.3-3 5h3v6H4zm9 0c0-5 2-9 6-11l1 2c-2 1.4-3 3.3-3 5h3v6h-7z"/></svg>';
  }
}

/** The flow, stage by stage in the order the product goes, the floor beside it and each problem as a card at its stage. */
export function flowSvg(inv: Pick<Investigation, 'stages' | 'findings'>, width: number, height: number, target?: string): string {
  const n = Math.max(1, inv.stages.length);
  const gap = 22;
  const rowH = Math.min(150, Math.floor((height - gap * (n - 1)) / n));
  const total = n * rowH + (n - 1) * gap;
  const leftW = 236;
  const cardX = leftW + 10, cardW = width - cardX - 14;
  const parts: string[] = ['<defs><filter id="sh" x="-5%" y="-10%" width="110%" height="130%"><feDropShadow dx="0" dy="1.5" stdDeviation="2" flood-color="#13294b" flood-opacity="0.10"/></filter></defs>'];
  /* the spine the product travels */
  parts.push('<path d="M58 ' + (rowH / 2) + 'V' + (total - rowH / 2) + '" stroke="' + C.lineStrong + '" stroke-width="3" stroke-dasharray="2 7" stroke-linecap="round"/>');
  inv.stages.forEach((s, i) => {
    const y = i * (rowH + gap);
    const fs = inv.findings.filter(f => f.stage === s.id).slice(0, 3);
    const hit = s.id === target;
    parts.push('<rect x="1" y="' + (y + 1) + '" width="' + (width - 2) + '" height="' + (rowH - 2) + '" rx="16" fill="' + (hit ? C.targetSoft : '#ffffff') + '" stroke="' + (hit ? C.target : C.line) + '" stroke-width="' + (hit ? 2.5 : 1.2) + '" filter="url(#sh)"/>');
    const ty = y + rowH / 2 - 34;
    parts.push('<rect x="24" y="' + ty + '" width="68" height="68" rx="18" fill="' + (hit ? C.target : C.accentSoft) + '"/>' + iconSvg(s.icon, 30, ty + 6, hit ? '#ffffff' : C.accent, 56 / 64));
    parts.push('<circle cx="92" cy="' + (ty + 2) + '" r="12" fill="' + C.ink + '"/><text x="92" y="' + (ty + 6.5) + '" text-anchor="middle" font-family="' + DISPLAY + '" font-size="13" font-weight="700" fill="#fff">' + (i + 1) + '</text>');
    const named = /^(.*?)\s*\((.*)\)\s*$/.exec(s.name);
    const nm = wrapWords(named ? named[1] : s.name, 14, 2);
    const sub = wrapWords([s.floor, named?.[2]].filter(Boolean).join(' · '), 20, 2);
    const block = nm.length * 18 + sub.length * 14 + (hit ? 26 : 0);
    const y0 = y + (rowH - block) / 2 + 13;
    parts.push('<text font-family="' + DISPLAY + '" font-size="15" font-weight="600" fill="' + C.ink + '">' + tspans(nm, 110, y0, 18) + '</text>');
    if (sub.length) parts.push('<text font-family="' + BODY + '" font-size="11.5" fill="' + C.muted + '">' + tspans(sub, 110, y0 + nm.length * 18 - 1, 14) + '</text>');
    if (hit) parts.push('<rect x="110" y="' + (y0 + nm.length * 18 + sub.length * 14 - 8) + '" width="112" height="20" rx="10" fill="' + C.target + '"/><text x="166" y="' + (y0 + nm.length * 18 + sub.length * 14 + 6) + '" text-anchor="middle" font-family="' + BODY + '" font-size="9.5" font-weight="700" letter-spacing="1" fill="#fff">PRIMARY TARGET</text>');
    const ch = fs.length ? Math.min(40, Math.floor((rowH - 20 - (fs.length - 1) * 7) / fs.length)) : 0;
    const top = y + (rowH - (fs.length * ch + (fs.length - 1) * 7)) / 2;
    fs.forEach((f, j) => {
      const cy = top + j * (ch + 7);
      const lines = wrapWords(f.title, Math.floor((cardW - 44) / 6.9), ch >= 36 ? 2 : 1);
      parts.push('<rect x="' + cardX + '" y="' + cy + '" width="' + cardW + '" height="' + ch + '" rx="10" fill="' + SEVERITY_SOFT[f.severity] + '"/><circle cx="' + (cardX + 16) + '" cy="' + (cy + ch / 2) + '" r="5.5" fill="' + SEVERITY_COLOUR[f.severity] + '"/>');
      parts.push('<text font-family="' + BODY + '" font-size="12.5" font-weight="500" fill="' + C.ink + '">' + tspans(lines, cardX + 30, cy + (lines.length > 1 ? ch / 2 - 3 : ch / 2 + 4.5), 15) + '</text>');
    });
    if (!fs.length) parts.push('<text x="' + cardX + '" y="' + (y + rowH / 2 + 5) + '" font-family="' + BODY + '" font-size="12.5" fill="' + C.muted + '">No problem recorded at this stage.</text>');
  });
  return '<svg xmlns="http://www.w3.org/2000/svg" width="' + width + '" height="' + total + '" viewBox="0 0 ' + width + ' ' + total + '">' + parts.join('') + '</svg>';
}

/** Cause and effect, top to bottom: each stage with its icon and its cause, the effect it passes on written on the arrow, the cost at the end. */
export function chainSvg(chain: readonly ChainLink[], width: number, result?: string, iconOf: (stage: string) => StageIcon = () => 'generic'): string {
  const boxH = 70, arrowH = 50, boxW = width - 140, x0 = 70;
  const parts: string[] = ['<defs><filter id="csh" x="-5%" y="-10%" width="110%" height="130%"><feDropShadow dx="0" dy="1.5" stdDeviation="2" flood-color="#13294b" flood-opacity="0.10"/></filter></defs>'];
  let y = 0;
  chain.forEach((c, i) => {
    parts.push('<rect x="' + x0 + '" y="' + y + '" width="' + boxW + '" height="' + boxH + '" rx="16" fill="#ffffff" stroke="' + C.line + '" filter="url(#csh)"/>');
    parts.push('<rect x="' + (x0 + 14) + '" y="' + (y + 11) + '" width="48" height="48" rx="13" fill="' + C.accentSoft + '"/>' + iconSvg(iconOf(c.stage), x0 + 18, y + 15, C.accent, 40 / 64));
    parts.push('<text x="' + (x0 + 78) + '" y="' + (y + 29) + '" font-family="' + DISPLAY + '" font-size="15" font-weight="600" fill="' + C.ink + '">' + esc(c.stage) + '</text>');
    parts.push('<text font-family="' + BODY + '" font-size="12.5" fill="' + C.muted + '">' + tspans(wrapWords(c.cause, Math.floor((boxW - 100) / 6.6), 1), x0 + 78, y + 50, 15) + '</text>');
    parts.push('<circle cx="' + (x0 + boxW - 22) + '" cy="' + (y + boxH / 2) + '" r="12" fill="' + C.ink + '"/><text x="' + (x0 + boxW - 22) + '" y="' + (y + boxH / 2 + 4.5) + '" text-anchor="middle" font-family="' + DISPLAY + '" font-size="12" font-weight="700" fill="#fff">' + (i + 1) + '</text>');
    y += boxH;
    if (i < chain.length - 1 || result) {
      parts.push('<path d="M' + (width / 2) + ' ' + (y + 5) + 'v' + (arrowH - 16) + '" stroke="' + C.sky + '" stroke-width="3" stroke-linecap="round"/><path d="M' + (width / 2 - 8) + ' ' + (y + arrowH - 13) + 'l8 9 8-9z" fill="' + C.sky + '"/>');
      parts.push('<text font-family="' + BODY + '" font-size="12" font-style="italic" fill="' + C.accent + '">' + tspans(wrapWords(c.effect, 46, 2), width / 2 + 18, y + 24, 14) + '</text>');
      y += arrowH;
    }
  });
  if (result) {
    const lines = wrapWords(result, Math.floor((boxW - 90) / 7.6), 2);
    parts.push('<rect x="' + x0 + '" y="' + y + '" width="' + boxW + '" height="' + (boxH + 6) + '" rx="16" fill="' + SEVERITY_COLOUR.high + '"/>');
    parts.push(glyph('warn', 30, '#ffffff').replace('<svg class="gly"', '<svg x="' + (x0 + 22) + '" y="' + (y + 23) + '"'));
    parts.push('<text font-family="' + DISPLAY + '" font-size="15.5" font-weight="600" fill="#ffffff">' + tspans(lines, x0 + 70, y + (lines.length > 1 ? 32 : 43), 19) + '</text>');
    y += boxH + 6;
  }
  return '<svg xmlns="http://www.w3.org/2000/svg" width="' + width + '" height="' + y + '" viewBox="0 0 ' + width + ' ' + y + '">' + parts.join('') + '</svg>';
}

/** The stages as a strip of tiles, the target marked — for the cover and the one-page handout. */
export function stripSvg(stages: Investigation['stages'], width: number, target?: string, dark = false): string {
  const n = Math.max(1, stages.length), gap = 20, w = (width - gap * (n - 1)) / n, h = 104;
  const parts = stages.map((s, i) => {
    const x = i * (w + gap), hit = s.id === target;
    const fill = hit ? C.target : dark ? 'rgba(255,255,255,0.10)' : C.soft;
    const ink = hit || dark ? '#ffffff' : C.ink;
    return '<rect x="' + (x + 1) + '" y="1" width="' + (w - 2) + '" height="' + (h - 2) + '" rx="14" fill="' + fill + '" stroke="' + (hit ? C.target : dark ? 'rgba(255,255,255,0.25)' : C.line) + '"/>'
      + iconSvg(s.icon, x + w / 2 - 20, 12, hit || dark ? '#ffffff' : C.accent, 40 / 64)
      + '<text font-family="' + DISPLAY + '" font-size="12.5" font-weight="600" text-anchor="middle" fill="' + ink + '">' + tspans(wrapWords(s.name.replace(/\s*\(.*\)\s*$/, ''), Math.max(8, Math.floor(w / 7.4)), 2), x + w / 2, 72, 14) + '</text>'
      + (i < n - 1 ? '<path d="M' + (x + w + 5) + ' ' + h / 2 + 'h' + (gap - 12) + '" stroke="' + (dark ? C.highlight : C.lineStrong) + '" stroke-width="2.5" stroke-linecap="round"/><path d="M' + (x + w + gap - 8) + ' ' + (h / 2 - 5) + 'l5 5-5 5" fill="none" stroke="' + (dark ? C.highlight : C.lineStrong) + '" stroke-width="2.5" stroke-linecap="round"/>' : '');
  });
  return '<svg xmlns="http://www.w3.org/2000/svg" width="' + width + '" height="' + h + '" viewBox="0 0 ' + width + ' ' + h + '">' + parts.join('') + '</svg>';
}

/** Full-page cover plate shared by the investigation PDF and editable Word cover. */
export function coverArt(width = 595, height = 842): string {
  const globe = Array.from({length: 11}, (_, i) => {
    const x = (i - 5) * 21;
    return `<path d="M0 -116 Q${2 * x} 0 0 116" fill="none"/>`;
  }).join('');
  const parallels = [-78, -40, 0, 40, 78].map(y =>
    `<ellipse cx="0" cy="${y}" rx="${Math.sqrt(116 ** 2 - y ** 2)}" ry="15" fill="none"/>`).join('');
  const contours = Array.from({length: 17}, (_, i) =>
    `<path d="M-30 ${800 + i * 8} C140 ${700 + i * 7},350 ${855 + i * 4},630 ${580 + i * 11}" fill="none" stroke="#69BDBB" stroke-opacity=".24"/>`).join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 595 842" preserveAspectRatio="none">
    <defs><linearGradient id="night" x2=".9" y2="1"><stop stop-color="#102342"/><stop offset=".56" stop-color="#152F4B"/><stop offset="1" stop-color="#123E48"/></linearGradient>
    <radialGradient id="sphere" cx=".32" cy=".23" r=".85"><stop stop-color="#B2F6DC"/><stop offset=".38" stop-color="#479FA5"/><stop offset=".8" stop-color="#193D62"/><stop offset="1" stop-color="#132944"/></radialGradient></defs>
    <rect width="595" height="842" fill="url(#night)"/>${contours}
    <g transform="translate(477 94) rotate(-22)"><ellipse rx="178" ry="46" fill="none" stroke="#72C9CE" stroke-opacity=".48"/>
    <circle r="116" fill="url(#sphere)"/><g stroke="#C2EEE9" stroke-width=".85" opacity=".32">${globe}${parallels}</g>
    <path d="M-178 0 A178 46 0 0 0 178 0" fill="none" stroke="#97E7DC" stroke-opacity=".78"/></g></svg>`;
}

export const severityOf = (fs: readonly Finding[]): Severity => (fs.some(f => f.severity === 'high') ? 'high' : fs.some(f => f.severity === 'medium') ? 'medium' : fs.some(f => f.severity === 'open') ? 'open' : 'low');
