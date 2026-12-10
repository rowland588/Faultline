/* THE REPORT KIT'S LOOK, IN THE HTML FILE (lib/data/reportHtml) — worked figures, severity, "what it means", actions and drawings
 * (lib/data/outputs ReportSectionExtras) as the same report's web page draws them. The paper's blocks are lib/data/reportLook. Pure. */
import { FIGURE_SOURCE_WORD, SEVERITY_SAID, type ReportCalc, type ReportSection } from './outputs';
import { C, SEVERITY_COLOUR } from './investigation/drawings';

const esc = (s: unknown): string => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
const tag = (s: ReportCalc['source'] | 'convention') => '<span class="lk-tag lk-' + s + '">' + esc(s === 'convention' ? 'Convention' : FIGURE_SOURCE_WORD[s]) + '</span>';

export function calcsHtml(calcs: readonly ReportCalc[], tiles: boolean): string {
  if (tiles) return '<div class="lk-tiles">' + calcs.map((c, j) => '<div class="lk-tile' + (c.source === 'estimated' ? ' lk-est' : j === 0 ? ' lk-hero' : '') + '">' + tag(c.source) + '<b>' + esc(c.result) + ' <small>' + esc(c.unit) + '</small></b><span>' + esc(c.label) + '</span><i>' + esc(c.worked) + '</i></div>').join('') + '</div>';
  return '<div class="lk-calcs">' + calcs.map(c => '<div class="lk-calc' + (c.source === 'estimated' ? ' lk-est' : '') + '"><div><b>' + esc(c.result) + ' <small>' + esc(c.unit) + '</small></b><span>' + esc(c.label) + '</span>' + tag(c.source) + '</div><div><code>' + esc(c.worked) + '</code> <span class="lk-f">(' + esc(c.formula) + ')</span><p>' + c.inputs.map(i => esc(i.said) + ' ' + tag(i.source) + (i.from ? ' <span class="lk-f">' + esc(i.from) + '</span>' : '')).join(' · ') + '</p>' + (c.note ? '<p class="lk-f">' + esc(c.note) + '</p>' : '') + '</div></div>').join('') + '</div>';
}

/** What a section carries beyond its words. */
export function extrasHtml(s: ReportSection, tableNote: boolean): string {
  const assign = (v?: string) => (v && v.trim() ? '<span>' + esc(v) + '</span>' : '<span class="lk-assign">to assign</span>');
  return (s.band ? '<aside class="lk-callout"><b>' + esc(s.band.label) + '</b>' + esc(s.band.said) + '</aside>' : '') + (s.meaning ? '<aside class="lk-callout"><b>' + (tableNote ? 'What it says' : 'What it means') + '</b>' + esc(s.meaning) + '</aside>' : '')
    + (s.open ? '<aside class="lk-callout lk-open"><b>Still open</b>' + esc(s.open) + '</aside>' : '')
    + (s.panels?.length ? '<div class="lk-panels">' + s.panels.map(p => '<section class="lk-panel' + (p.tone === 'open' ? ' lk-open' : '') + '"><b>' + esc(p.label) + '</b><ul>' + p.items.map(i => '<li>' + esc(i) + '</li>').join('') + '</ul></section>').join('') + '</div>' : '')
    + (s.calcs?.length && !s.tiles ? calcsHtml(s.calcs, false) : '')
    + (s.drawing ? '<figure class="lk-drawing">' + s.drawing.svg + (s.drawing.caption ? '<figcaption>' + esc(s.drawing.caption) + '</figcaption>' : '') + '</figure>' : '')
    + (s.actions?.length ? '<ol class="lk-actions">' + s.actions.map(a => '<li>' + (a.stage ? '<small>' + esc(a.stage) + '</small>' : '') + '<span>' + esc(a.text) + '</span><em>Owner ' + assign(a.owner) + ' · By ' + assign(a.due) + '</em></li>').join('') + '</ol>' : '');
}
/** A card head's colour and pill. */
export const severityHtml = (s: ReportSection): string => (s.severity ? '<span class="lk-sev" style="background:' + SEVERITY_COLOUR[s.severity] + '">' + esc(SEVERITY_SAID[s.severity]) + '</span>' : '');
export const lookStyles = '.look .slide{border-top:6px solid var(--lk-band,' + C.action + ')}.lk-sev{display:inline-block;color:#fff;font-size:11px;font-weight:800;letter-spacing:.08em;text-transform:uppercase;border-radius:20px;padding:3px 10px;margin-left:8px;vertical-align:middle}.lk-stage{display:block;font-size:12px;color:var(--muted);letter-spacing:.1em;text-transform:uppercase;font-weight:700;margin-top:4px}'
  + '.lk-tag{display:inline-block;font-size:10px;font-weight:800;letter-spacing:.06em;text-transform:uppercase;border-radius:20px;padding:2px 8px;background:' + C.accentSoft + ';color:' + C.accent + '}.lk-stated,.lk-convention{background:#e8eef5;color:#354d68}.lk-estimated{background:' + C.amber + ';color:#fff}'
  + '.lk-tiles{display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:12px;margin:12px 0}.lk-tile{border:1px solid var(--line);border-radius:16px;padding:14px 16px;display:flex;flex-direction:column;gap:4px}.lk-tile b{font-size:34px;line-height:1.05}.lk-tile small{font-size:14px;font-weight:500}.lk-tile i{font-size:11px;color:var(--muted);font-style:normal}.lk-hero{background:linear-gradient(135deg,' + C.ink + ',' + C.action + ');color:#fff;border:0}.lk-hero i{color:' + C.highlight + '}.lk-est{background:' + C.amberSoft + ';border:1.5px solid ' + C.amber + '}'
  + '.lk-calc{display:grid;grid-template-columns:minmax(150px,1fr) 3fr;gap:16px;border:1px solid var(--line);border-radius:12px;padding:10px 14px;margin:8px 0}.lk-calc b{font-size:22px;display:block}.lk-calc span{display:block;font-size:13px}.lk-calc code{background:' + C.soft + ';border-radius:6px;padding:2px 6px}.lk-calc p{margin:4px 0;font-size:13px}.lk-f{color:var(--muted);font-size:12px}.lk-calc.lk-est{box-shadow:inset 4px 0 0 ' + C.amber + '}'
  + '.lk-callout{background:' + C.accentSoft + ';border-radius:12px;padding:10px 14px;margin:12px 0}.lk-callout b{display:block;font-size:11px;letter-spacing:.12em;text-transform:uppercase;color:' + C.accent + '}.lk-open{background:#f0ebfb}.lk-open b{color:#7c5cd6}'
  + '.lk-panels{display:grid;grid-template-columns:repeat(auto-fit,minmax(240px,1fr));gap:12px;margin:12px 0}.lk-panel{background:' + C.accentSoft + ';border-radius:12px;padding:12px 16px}.lk-panel b{font-size:11px;letter-spacing:.12em;text-transform:uppercase;color:' + C.accent + '}.lk-panel.lk-open{background:#f0ebfb}.lk-panel.lk-open b{color:#7c5cd6}.lk-panel ul{margin:6px 0 0;padding-left:18px}'
  + '.lk-drawing{margin:14px 0;overflow-x:auto}.lk-drawing svg{max-width:100%;height:auto}.lk-drawing figcaption{font-size:13px;color:var(--muted)}'
  + '.lk-actions{padding-left:22px}.lk-actions li{margin:8px 0}.lk-actions small{display:block;color:var(--muted);text-transform:uppercase;letter-spacing:.06em;font-weight:700}.lk-actions em{display:block;font-style:normal;font-size:13px;color:var(--muted)}.lk-assign{color:#92400e;font-style:italic}'
  + '.look .hero{background:linear-gradient(160deg,' + C.ink + ',' + C.action + ' 62%,' + C.accent + ');color:#fff;border-radius:24px;padding:clamp(28px,6vw,64px)}.look .hero .eyebrow,.look .hero .meta{color:' + C.highlight + '}';
