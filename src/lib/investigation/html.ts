/* THE INVESTIGATION REPORT, DRAWN (lib/investigation/model → one HTML file of fixed A4 pages), in LUNA's look. The skeleton is fixed and
 * the same every time: cover; a one-page summary; the flow by floor with each problem where it was seen; findings by stage as cards,
 * photos two to a row; the impact with every formula printed and every estimate in amber; side-by-side tables; cause and effect; "Where we
 * attack", a poster that works printed on its own; key points; and every photo with its caption and time. The model only filled the
 * model: the code draws every page, works every number and draws every picture (lib/investigation/svg). Pure. */
import { PRODUCT } from '../product';
import { SEVERITY_WORD, SOURCE_WORD, WASTE_WORD, calcOf, photoNumber, photoOf, stageOf, type Calc, type CalcInput, type Finding, type Investigation, type Measurement, type Photo, type Source, type StageIcon } from './model';
import { calcLine, fmt, withUnit } from './maths';
import { BODY_W, PAGE, POSTER_TOP, PHOTO_H, PHOTO_H_LARGE, PHOTOS_PER_FINDING, observationText, photoRowHeight, planPages, shorten, type PagePlan, type Plan } from './layout';
import { C, SEVERITY_COLOUR, SEVERITY_SOFT, chainSvg, coverArt, esc, flowSvg, glyph, iconTile, stripSvg } from './svg';
import { layoutOfRules, type HouseRule } from './houseRules';

/** Figures shown as chips with a finding; the rest are in its words and in the impact. */
export const MEASURES_PER_FINDING = 6;
export interface Picture { dataUrl: string; width?: number; height?: number }
/** Font files for the report's two faces (LUNA's display and body faces); left out, the page falls back to the faces the device has. */
export interface ReportFonts { display?: string; body?: string }
export interface RenderInputs { inv: Investigation; images: ReadonlyMap<string, Picture>; printed: string; rules?: readonly HouseRule[]; fonts?: ReportFonts }

const SOURCE_CLASS: Record<Source, string> = { measured: 'm', stated: 's', estimated: 'e' };
export const sourceTag = (s: Source): string => '<span class="tag ' + SOURCE_CLASS[s] + '">' + esc(SOURCE_WORD[s]) + '</span>';
const p = (t: string) => esc(t).replace(/\n/g, '<br>');

const CSS = (String.raw`
@page { size: A4; margin: 0 }
* { box-sizing: border-box }
html, body { margin: 0; padding: 0; background: #cfdbe6 }
body { font-family: LunaBody, Inter, 'Inter Variable', Arial, Helvetica, sans-serif; color: @INK; font-size: 13px; line-height: 1.45; -webkit-print-color-adjust: exact; print-color-adjust: exact; font-feature-settings: 'tnum' 1 }
.d { font-family: LunaDisplay, Outfit, 'Outfit Variable', Inter, Arial, sans-serif }
.page { width: @PWpx; height: @PAGEHpx; padding: @PADpx @PADpx 30px; position: relative; overflow: hidden; background: #fff; margin: 0 auto 16px; break-after: page; page-break-after: always; display: flex; flex-direction: column }
.page:last-child { break-after: auto; page-break-after: auto }
@media print { html, body { background: #fff } .page { margin: 0 } }
.ph { height: @HEADpx; flex: none; display: flex; flex-direction: column; justify-content: flex-end; padding-bottom: 10px; position: relative }
.ph:after { content: ''; position: absolute; left: 0; bottom: 0; width: 56px; height: 4px; border-radius: 2px; background: @ACCENT }
.ph .k { display: flex; justify-content: space-between; align-items: center; font-size: 10.5px; color: @MUTED }
.ph .k .sec { display: inline-flex; align-items: center; gap: 8px; font-weight: 700; letter-spacing: .14em; text-transform: uppercase; color: @ACCENT }
.ph .k .no { background: @INK; color: #fff; border-radius: 6px; padding: 1px 7px; letter-spacing: .04em; font-size: 10px }
.ph h2 { margin: 6px 0 0; font-size: 27px; line-height: 1.1; color: @INK; font-weight: 600; letter-spacing: -.01em }
.pb { flex: 1; overflow: hidden; padding-top: 18px; min-height: 0 }
.pf { height: @FOOTpx; flex: none; font-size: 10px; color: @MUTED; display: flex; justify-content: space-between; align-items: flex-end; letter-spacing: .02em }
.pf .mk { display: inline-flex; align-items: center; gap: 6px; font-weight: 700; letter-spacing: .2em; color: @INK }
.pf .mk i { width: 9px; height: 9px; border-radius: 50%; background: linear-gradient(135deg, @SKY, @ACCENT); display: inline-block }
.tag { display: inline-block; font-size: 9.5px; font-weight: 700; letter-spacing: .05em; padding: 2px 7px; border-radius: 20px; vertical-align: 1px; white-space: nowrap; text-transform: uppercase }
.tag.m { background: @ACCENTSOFT; color: @ACCENT } .tag.s { background: #e8eef5; color: #354d68 } .tag.e { background: @AMBER; color: #fff; letter-spacing: .1em }
.sev { display: inline-flex; align-items: center; gap: 6px; font-size: 10px; font-weight: 700; padding: 4px 11px; border-radius: 20px; color: #fff; text-transform: uppercase; letter-spacing: .07em; white-space: nowrap }
.chip { display: inline-block; font-size: 11px; padding: 3px 9px; background: @SOFT; border: 1px solid @LINE; border-radius: 20px; color: #354d68; margin: 0 5px 5px 0; white-space: nowrap }
.chip b { color: @INK }
h3 { font-size: 16px; margin: 0 0 8px; color: @INK; font-weight: 600 }
.lbl { font-size: 10.5px; letter-spacing: .16em; text-transform: uppercase; color: @ACCENT; font-weight: 700; margin: 0 0 8px; display: flex; align-items: center; gap: 8px }
.lbl:before { content: ''; width: 14px; height: 2px; background: @ACCENT; border-radius: 1px }
/* cover */
.cover { padding: 0 }
.cover .band { position: relative; background: linear-gradient(160deg, @INK 0%, @ACTION 62%, @ACCENT 130%); color: #fff; padding: 52px @PADpx 44px; height: 590px; flex: none; display: flex; flex-direction: column; overflow: hidden }
.cover .art { position: absolute; left: 0; top: 0 }
.cover .mark { position: relative; display: flex; align-items: center; gap: 10px; font-size: 16px; letter-spacing: .34em; font-weight: 700 }
.cover .mark i { width: 18px; height: 18px; border-radius: 50%; background: radial-gradient(circle at 35% 35%, @HIGHLIGHT, @SKY 60%, @ACCENT); display: inline-block }
.cover .kind { position: relative; margin-top: auto; font-size: 12px; letter-spacing: .26em; color: @HIGHLIGHT; font-weight: 700 }
.cover h1 { position: relative; font-size: 46px; line-height: 1.06; margin: 12px 0 18px; font-weight: 600; letter-spacing: -.02em; max-width: 620px }
.cover .meta { position: relative; display: flex; flex-wrap: wrap; gap: 8px }
.cover .meta span { font-size: 12.5px; padding: 5px 12px; border-radius: 20px; background: rgba(255,255,255,.12); border: 1px solid rgba(255,255,255,.22) }
.cover .flowline { position: relative; font-size: 13px; color: #cfe3f2; margin-top: 14px; max-width: 640px }
.cover .rest { padding: 26px @PADpx 0; flex: 1; display: flex; flex-direction: column; overflow: hidden; min-height: 0 }
.toc { display: grid; grid-template-columns: repeat(3, 1fr); gap: 8px 10px; margin: 2px 0 16px }
.toc div { display: flex; align-items: center; gap: 10px; font-size: 12px; color: @INK; padding: 7px 10px; border-radius: 10px; background: @SOFT }
.toc b { font-size: 15px; color: @ACCENT; min-width: 20px }
.legend { font-size: 11.5px; color: #354d68; display: flex; gap: 16px; flex-wrap: wrap }
.made { font-size: 11px; color: @MUTED; margin-top: 10px }
/* summary */
.problem { font-size: 14px; line-height: 1.55; margin: 0 0 16px; padding: 12px 18px; background: @SOFT; border-radius: 12px; border-left: 4px solid @ACCENT }
.tiles { display: grid; grid-template-columns: repeat(3, 1fr); gap: 12px; margin: 0 0 10px }
.tile { border-radius: 14px; padding: 12px 16px; height: 120px; overflow: hidden; position: relative; background: #fff; border: 1px solid @LINE; display: flex; flex-direction: column }
.tile > div:first-child { position: absolute; right: 12px; top: 11px }
.tile .v { font-size: 30px; font-weight: 600; color: @INK; line-height: 1; margin-top: 18px; letter-spacing: -.01em } .tile .u { display: block; margin-top: 3px; font-size: 12px; color: #354d68; font-weight: 500; letter-spacing: 0 }
.tile .l { font-size: 11.5px; color: #354d68; margin-top: 6px; line-height: 1.3 }
.tile .fx { font-size: 9.5px; color: @MUTED; margin-top: auto; line-height: 1.3; white-space: nowrap; overflow: hidden; text-overflow: ellipsis }
.tile.e { background: @AMBERSOFT; border: 1.5px solid @AMBER }
.tile.hero { grid-column: span 2; height: 160px; background: linear-gradient(135deg, @INK, @ACTION); border: 0; color: #fff; padding: 18px 22px }
.tile.hero.e { background: linear-gradient(135deg, #5b3a06, #9a5b0a); }
.tile.hero .v { font-size: 58px; color: #fff; margin-top: 16px } .tile.hero .u { display: inline; color: @HIGHLIGHT; font-size: 17px } .tile.hero .l { color: #dbe8f3; font-size: 13px } .tile.hero .fx { color: @HIGHLIGHT; font-size: 10.5px }
.tiles .tall { height: 160px }
.money { font-size: 11.5px; color: @MUTED; margin: 0 0 18px }
.target { display: flex; gap: 16px; align-items: flex-start; border-radius: 14px; padding: 14px 18px; margin: 0 0 16px; background: @TARGETSOFT; border: 1.5px solid @TARGET }
.target .t { font-size: 19px; font-weight: 600; color: #9a3412; margin: 0 0 4px; line-height: 1.2 }
.target .w { font-size: 13px; color: #4a2a14 }
.tgi { flex: none; width: 48px; height: 48px; border-radius: 14px; background: @TARGET; display: flex; align-items: center; justify-content: center }
.acts { display: flex; flex-direction: column; gap: 8px }
.act { display: grid; grid-template-columns: 34px 1fr auto; gap: 12px; align-items: center; padding: 8px 12px; border-radius: 12px; border: 1px solid @LINE }
.num { width: 30px; height: 30px; border-radius: 50%; background: @INK; color: #fff; display: flex; align-items: center; justify-content: center; font-weight: 700; font-size: 14px }
.who { display: flex; gap: 6px; flex-wrap: wrap; justify-content: flex-end }
.pill { font-size: 10.5px; padding: 3px 9px; border-radius: 20px; background: @SOFT; color: @INK; white-space: nowrap }
.pill.assign { background: #fff; border: 1.5px dashed @AMBER; color: #92400e; font-style: italic }
/* flow */
.key { display: flex; gap: 16px; font-size: 11px; color: @MUTED; margin-top: 12px; align-items: center }
.key span { display: inline-flex; align-items: center; gap: 6px } .key i { width: 10px; height: 10px; border-radius: 50%; display: inline-block }
/* findings */
.stage { display: flex; align-items: center; gap: 12px; margin: 2px 0 12px }
.stage .s1 { font-size: 10px; letter-spacing: .14em; text-transform: uppercase; color: @MUTED; font-weight: 700 } .stage .s2 { font-size: 19px; font-weight: 600; color: @INK; line-height: 1.1 }
.stage .rule { flex: 1; height: 1px; background: @LINE; margin-left: 6px }
.f { border-radius: 14px; border: 1px solid @LINE; margin: 0 0 16px; overflow: hidden; background: #fff; box-shadow: 0 1px 3px rgba(19,41,75,.06) }
.f .band { height: 6px }
.f .fh { display: flex; justify-content: space-between; align-items: flex-start; gap: 12px; padding: 12px 16px 8px }
.f .fh .t { font-size: 15.5px; font-weight: 600; color: @INK; line-height: 1.25 }
.f .fh .cs { margin-top: 6px }
.f .fb { padding: 0 16px 14px }
.f .ob { margin: 2px 0 0; font-size: 13px }
.f .q { margin: 10px 0 0; display: flex; gap: 8px; font-style: italic; color: #354d68; font-size: 12.5px } .f .q .gly { flex: none; margin-top: 1px }
.f .ms { margin: 10px 0 0 }
.callout { display: flex; gap: 12px; margin: 10px 0 0; padding: 10px 14px; border-radius: 12px; background: @ACCENTSOFT; font-size: 12.5px; color: #0d3f49 }
.callout .gly { flex: none; margin-top: 1px } .callout b { display: block; font-size: 10px; letter-spacing: .14em; text-transform: uppercase; color: @ACCENT; margin-bottom: 2px }
.callout.open { background: #f0ebfb; color: #3b2a6b } .callout.open b { color: #7c5cd6 }
.grid2 { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; margin-top: 12px } .grid1 { display: grid; grid-template-columns: 1fr; gap: 12px; margin-top: 12px }
.ph-box { height: @PHOTOpx; border-radius: 10px; background: @CANVAS; display: flex; align-items: center; justify-content: center; overflow: hidden }
.ph-box.large { height: @PHOTOLpx } .ph-box img { max-width: 100%; max-height: 100%; object-fit: contain; display: block }
.ph-box .none { color: @MUTED; padding: 20px; text-align: center; font-size: 12px }
.cap { font-size: 10.5px; color: #354d68; margin-top: 5px; height: 30px; overflow: hidden; line-height: 1.35 }
.cap b { display: inline-block; background: @INK; color: #fff; border-radius: 5px; padding: 0 5px; margin-right: 4px; font-size: 9.5px; letter-spacing: .03em }
.more { font-size: 11px; color: @MUTED; margin-top: 6px }
/* impact */
.lead { margin: 0 0 14px; font-size: 12.5px; color: #354d68 }
.heroes { display: grid; grid-template-columns: repeat(3, 1fr); gap: 12px; margin: 0 0 18px }
.heroes .tile { height: 164px }
.heroes .tile:first-child { background: linear-gradient(135deg, @INK, @ACTION); border: 0; color: #fff }
.heroes .tile:first-child .v { color: #fff } .heroes .tile:first-child .u { color: @HIGHLIGHT } .heroes .tile:first-child .l { color: #dbe8f3 } .heroes .tile:first-child .fx { color: @HIGHLIGHT }
.heroes .tile .v { font-size: 40px; margin-top: 22px } .heroes .tile .u { font-size: 13px } .heroes .tile .fx { white-space: normal; max-height: 26px }
.calc { display: grid; grid-template-columns: 180px 1fr; gap: 16px; padding: 9px 12px; border-radius: 10px; margin: 0 0 6px; background: #fff; border: 1px solid @LINE }
.calc.e { background: @AMBERSOFT; border-color: @AMBER; box-shadow: inset 4px 0 0 @AMBER }
.calc .r { font-size: 21px; font-weight: 600; color: @INK; line-height: 1.1 } .calc .r small { font-size: 12px; font-weight: 500; color: #354d68 }
.calc .n { font-size: 11.5px; color: #354d68; margin-top: 3px }
.calc .w { font-family: ui-monospace, 'DejaVu Sans Mono', Menlo, Consolas, monospace; font-size: 11.5px; background: @SOFT; color: @INK; padding: 2px 7px; border-radius: 6px }
.calc .fm { color: @MUTED; font-size: 11px }
.calc .tag { font-size: 8.5px; padding: 1px 6px } .calc .ins { margin-top: 4px; font-size: 11px; color: #354d68; line-height: 1.65 } .calc .as { font-size: 11px; color: @MUTED; margin-top: 2px }
/* compare */
.tbl { border-radius: 12px; overflow: hidden; border: 1px solid @LINE; margin: 0 0 8px }
table { border-collapse: collapse; width: 100% } td, th { text-align: left; vertical-align: top; padding: 7px 10px; font-size: 12.5px }
th { font-size: 10px; letter-spacing: .1em; text-transform: uppercase; color: #fff; background: @INK; font-weight: 700 }
tr:nth-child(even) td { background: @SOFT } td:first-child { color: @INK; font-weight: 600 }
.cap-read { display: flex; gap: 10px; padding: 10px 14px; margin: 8px 0 0; font-size: 12.5px; border-radius: 12px; background: @ACCENTSOFT; color: #0d3f49 } .cap-read .gly { flex: none }
/* attack: the poster */
.attack { padding: 0 }
.attack .top { position: relative; background: linear-gradient(150deg, @INK 0%, @ACTION 70%, @ACCENT 140%); color: #fff; padding: 26px @PADpx 22px; height: @POSTERpx; flex: none; overflow: hidden }
.attack .top .art { position: absolute; right: 0; top: 0 }
.attack .top .kick { position: relative; font-size: 11px; letter-spacing: .26em; color: @HIGHLIGHT; font-weight: 700 }
.attack .top h1 { position: relative; margin: 6px 0 6px; font-size: 54px; line-height: 1; font-weight: 700; letter-spacing: -.02em }
.attack .top .sub { position: relative; color: #cfe3f2; font-size: 13px }
.attack .body { padding: 22px @PADpx 0; flex: 1; overflow: hidden; min-height: 0; display: flex; flex-direction: column }
.attack .target { margin: 0 0 14px; padding: 14px 18px; background: linear-gradient(135deg, #fff1e8, #ffe4d2); }
.attack .target .t { font-size: 20px }
.attack .tgi { width: 58px; height: 58px; border-radius: 16px }
.stakes { display: grid; grid-template-columns: repeat(3, 1fr); gap: 10px; margin: 0 0 14px }
.attack .body > svg { flex: none; height: 88px; width: auto; align-self: center }
.stake { border-radius: 14px; padding: 10px 14px; background: @SOFT; height: 84px; overflow: hidden }
.stake.e { background: @AMBERSOFT; border: 1.5px solid @AMBER }
.stake .v { font-size: 25px; font-weight: 600; color: @INK; line-height: 1.05 } .stake .v small { font-size: 13px; color: #354d68; font-weight: 500 }
.stake .l { font-size: 11.5px; color: #354d68; margin-top: 4px }
.stake.txt { display: flex; align-items: center; font-size: 12px; color: @INK; font-weight: 500 }
.attack .act { padding: 5px 12px; border-radius: 10px; grid-template-columns: 30px 1fr auto }
.attack .num { width: 26px; height: 26px; font-size: 12.5px; background: @TARGET }
.attack .act .tx { font-size: 12.5px } .attack .act .st { font-size: 10px; color: @MUTED; letter-spacing: .06em; text-transform: uppercase; font-weight: 700 }
.attack .standalone { margin-top: auto; font-size: 10.5px; color: @MUTED; padding-top: 10px }
/* key points */
.kp { display: flex; flex-direction: column; gap: 8px; margin: 0 0 20px }
.kp div { display: grid; grid-template-columns: 40px 1fr; gap: 10px; align-items: baseline; font-size: 14px; color: @INK; padding: 8px 14px 8px 8px; border-radius: 12px; background: @SOFT }
.kp div b { font-size: 24px; color: @ACCENT; text-align: right; line-height: 1 }
.openp { border-radius: 14px; background: #f0ebfb; padding: 12px 16px; margin: 0 0 18px }
.openp ul { margin: 0; padding-left: 18px } .openp li { margin: 0 0 4px; font-size: 12.5px; color: #3b2a6b }
ul.sm { padding-left: 18px; margin: 0 0 16px } ul.sm li { margin: 0 0 4px; font-size: 11.5px; color: #354d68 }
.ap { display: grid; grid-template-columns: 1fr 1fr; gap: 14px 16px }
`).replace(/@PHOTOL/g, String(PHOTO_H_LARGE)).replace(/@PHOTO/g, String(PHOTO_H)).replace(/@PW/g, String(PAGE.w)).replace(/@PAGEH/g, String(PAGE.h - 1)).replace(/@POSTER/g, String(POSTER_TOP)).replace(/@PAD/g, String(PAGE.pad)).replace(/@HEAD/g, String(PAGE.head)).replace(/@FOOT/g, String(PAGE.foot))
  .replace(/@INK/g, C.ink).replace(/@ACTION/g, C.action).replace(/@ACCENTSOFT/g, C.accentSoft).replace(/@ACCENT/g, C.accent).replace(/@HIGHLIGHT/g, C.highlight).replace(/@SKY/g, C.sky).replace(/@CANVAS/g, C.canvas).replace(/@SOFT/g, C.soft).replace(/@LINE/g, C.line).replace(/@MUTED/g, C.muted).replace(/@TARGETSOFT/g, C.targetSoft).replace(/@TARGET/g, C.target).replace(/@AMBERSOFT/g, C.amberSoft).replace(/@AMBER/g, C.amber);

const fontFaces = (f?: ReportFonts): string => [f?.display ? "@font-face { font-family: LunaDisplay; src: url('" + f.display + "') format('woff2'); font-weight: 100 900 }" : '', f?.body ? "@font-face { font-family: LunaBody; src: url('" + f.body + "') format('woff2'); font-weight: 100 900 }" : ''].join('\n');

const head = (no: number, section: string, right: string, title: string) => '<div class="ph"><div class="k"><span class="sec"><span class="no">' + String(no).padStart(2, '0') + '</span>' + esc(section) + '</span><span>' + esc(right) + '</span></div><h2 class="d">' + esc(title) + '</h2></div>';
const foot = (inv: Investigation, n: number, of: number) => '<div class="pf"><span class="mk"><i></i>' + esc(PRODUCT.mark) + '</span><span>' + esc(inv.title + ' · ' + inv.date) + '</span><span>Page ' + n + ' of ' + of + '</span></div>';
const clock = (at?: number) => (at ? new Date(at).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', timeZone: 'Europe/London' }) : '');
const pill = (v: string | undefined, prefix = '') => (v && v.trim() ? '<span class="pill">' + esc(prefix + v) + '</span>' : '<span class="pill assign">' + esc(prefix) + 'to assign</span>');
const valueSaid = (v: number, unit: string) => withUnit(v, unit, v % 1 ? 2 : 0);
const inputSaid = (i: CalcInput) => esc(i.label) + ' <b>' + esc(valueSaid(i.value, i.unit)) + '</b> ' + (i.constant ? '<span class="tag s">Convention</span>' : sourceTag(i.source)) + (i.from && !i.calc ? ' <span style="color:' + C.muted + '">' + esc(i.from) + '</span>' : '');
const measureChip = (m: Measurement) => '<span class="chip">' + esc(m.label) + ': <b>' + esc(valueSaid(m.value, m.unit)) + '</b> ' + sourceTag(m.source) + '</span>';

function photoCell(inv: Investigation, images: RenderInputs['images'], ph: Photo, large = false, height?: number): string {
  const n = photoNumber(inv, ph);
  const img = images.get(ph.id);
  const box = img ? '<img src="' + img.dataUrl + '" alt="' + esc(ph.caption) + '">' : '<div class="none">' + glyph('open', 26, C.muted) + '<br>Photo ' + n + ' is not on this device: ' + esc(ph.caption) + '</div>';
  const t = clock(ph.at);
  return '<div><div class="ph-box' + (large ? ' large' : '') + '"' + (height ? ' style="height:' + Math.round(height) + 'px"' : '') + '>' + box + '</div><div class="cap"><b>PHOTO ' + n + (ph.of ? ' · ENLARGED' : '') + '</b>' + (t ? t + ' — ' : '') + esc(ph.caption) + '</div></div>';
}

function findingHtml(inv: Investigation, i: RenderInputs, f: Finding, large: boolean, concise: boolean): string {
  const photos = f.photos.map(id => photoOf(inv, id)).filter((x): x is Photo => !!x);
  const shown = photos.slice(0, PHOTOS_PER_FINDING);
  const ms = f.measurements.map(id => inv.measurements.find(m => m.id === id)).filter((m): m is Measurement => !!m).slice(0, MEASURES_PER_FINDING);
  const colour = SEVERITY_COLOUR[f.severity];
  const chips = (f.line ? '<span class="chip">Line ' + esc(f.line) + '</span>' : '') + f.waste.map(w => '<span class="chip">' + esc(WASTE_WORD[w]) + '</span>').join('');
  return '<div class="f"><div class="band" style="background:' + colour + '"></div><div class="fh" style="background:linear-gradient(180deg,' + SEVERITY_SOFT[f.severity] + ',#fff)"><div><div class="t d">' + esc(f.title) + '</div>' + (chips ? '<div class="cs">' + chips + '</div>' : '') + '</div><span class="sev" style="background:' + colour + '">' + esc(SEVERITY_WORD[f.severity]) + '</span></div>'
    + '<div class="fb"><div class="ob">' + p(observationText(f, { concise })) + '</div>'
    + f.quotes.map(q => '<div class="q">' + glyph('quote', 16, C.lineStrong) + '<span>' + esc(q) + '</span></div>').join('')
    + (ms.length ? '<div class="ms">' + ms.map(measureChip).join('') + '</div>' : '')
    + (f.meaning ? '<div class="callout">' + glyph('meaning', 22, C.accent) + '<div><b>What it means</b>' + p(concise ? shorten(f.meaning, 220) : f.meaning) + '</div></div>' : '')
    + (f.open ? '<div class="callout open">' + glyph('open', 22, '#7c5cd6') + '<div><b>Still open</b>' + esc(f.open) + '</div></div>' : '')
    + (shown.length ? '<div class="' + (large ? 'grid1' : 'grid2') + '">' + shown.map(ph => photoCell(inv, i.images, ph, large, large ? photoRowHeight([ph], true) : photoRowHeight(shown, false))).join('') + '</div>' : '')
    + (photos.length > shown.length ? '<div class="more">+ ' + (photos.length - shown.length) + ' more photo' + (photos.length - shown.length === 1 ? '' : 's') + ' in the appendix.</div>' : '')
    + '</div></div>';
}

/** A headline number as a tile: the result large, what it is, and the working in small print underneath. */
const tile = (c: Calc, cls = ''): string => '<div class="tile ' + cls + (c.source === 'estimated' ? ' e' : '') + '"><div>' + sourceTag(c.source) + '</div><div class="v d">' + esc(fmt(c.result, c.dp)) + ' <span class="u">' + esc(c.unit) + '</span></div><div class="l">' + esc(c.label) + '</div><div class="fx">' + esc(calcLine(c)) + '</div></div>';

function calcHtml(c: Calc): string {
  return '<div class="calc' + (c.source === 'estimated' ? ' e' : '') + '"><div><div class="r d">' + esc(fmt(c.result, c.dp)) + ' <small>' + esc(c.unit) + '</small></div><div class="n">' + esc(c.label) + ' ' + sourceTag(c.source) + '</div></div>'
    + '<div><div class="n"><span class="w">' + esc(calcLine(c)) + '</span> <span class="fm">(' + esc(c.formula) + ')</span></div>'
    + '<div class="ins">' + c.inputs.map(inputSaid).join(' · ') + '</div>'
    + (c.note ? '<div class="as">' + esc(c.note) + '</div>' : '') + '</div></div>';
}

/** The stage the primary target names, for the drawings. */
export const targetStageOf = (inv: Pick<Investigation, 'stages' | 'target'>): string | undefined => inv.target.stage ?? inv.stages.find(s => inv.target.title.toLowerCase().includes(s.name.toLowerCase().split(/[ (]/)[0]))?.id;
/** The icon of the stage a line of the chain names. */
const iconNamed = (inv: Investigation) => (name: string): StageIcon => {
  const n = name.toLowerCase();
  return inv.stages.find(s => n.includes(s.name.toLowerCase().split(/[ (]/)[0]) || s.name.toLowerCase().includes(n.split(/[ (]/)[0]))?.icon ?? 'generic';
};

/** The report as one HTML file of A4 pages, and the plan it was drawn from. */
export function investigationHtml(i: RenderInputs): { html: string; plan: Plan } {
  const inv = i.inv;
  const o = layoutOfRules(i.rules ?? []);
  const plan = planPages(inv, o);
  const N = plan.pages.length;
  const numberOf = (k: PagePlan['kind']) => plan.pages.findIndex(x => x.kind === k) + 1;
  const sections = plan.pages.filter(x => x.kind !== 'cover' && !x.continued);
  const sectionNo = (k: PagePlan['kind']) => sections.findIndex(x => x.kind === k) + 1;
  const targetStage = targetStageOf(inv);
  const heads = inv.headline.map(id => calcOf(inv, id)).filter((c): c is Calc => !!c).slice(0, 5);
  const pages = plan.pages.map((pg, ix) => {
    const n = ix + 1;
    const right = inv.area + ' · ' + inv.date;
    const section = pg.title.replace(/ —.*$/, '');
    const wrap = (title: string, body: string, cls = '') => '<section class="page ' + cls + '" data-kind="' + pg.kind + '">' + head(sectionNo(pg.kind), section, right, title) + '<div class="pb">' + body + '</div>' + foot(inv, n, N) + '</section>';
    switch (pg.kind) {
      case 'cover': {
        const toc = sections.map((x, j) => '<div><b class="d">' + String(j + 1).padStart(2, '0') + '</b><span>' + esc(x.title.replace(/ —.*$/, '')) + '</span></div>').join('');
        return '<section class="page cover" data-kind="cover"><div class="band">' + coverArt(PAGE.w, 590) + '<div class="mark d"><i></i>' + esc(PRODUCT.mark) + '</div><div class="kind">INVESTIGATION REPORT</div><h1 class="d">' + esc(inv.title) + '</h1>'
          + '<div class="meta"><span>' + esc(inv.area) + '</span><span>' + esc(inv.date) + '</span>' + (inv.preparedFor ? '<span>For ' + esc(inv.preparedFor) + '</span>' : '') + '</div><div class="flowline">' + esc(inv.flowLine) + '</div></div>'
          + '<div class="rest"><div class="lbl">The flow walked</div>' + stripSvg(inv.stages, BODY_W, targetStage) + '<div class="lbl" style="margin-top:20px">Inside</div><div class="toc">' + toc + '</div>'
          + '<div class="legend"><span>' + sourceTag('measured') + ' read from a screen, scale or count</span><span>' + sourceTag('stated') + ' said on the walk</span><span>' + sourceTag('estimated') + ' not measured — check it</span></div>'
          + '<div class="made">' + esc([inv.preparedBy ? 'Prepared by ' + inv.preparedBy + '.' : '', 'Printed ' + i.printed + '.'].filter(Boolean).join(' ')) + '</div>'
          + '</div><div style="padding:0 ' + PAGE.pad + 'px 30px">' + foot(inv, n, N) + '</div></section>';
      }
      case 'summary': {
        const problem = '<div class="lbl">The problem</div><div class="problem">' + p(o.concise ? shorten(inv.problem, 420) : inv.problem) + '</div>';
        const impact = heads.length ? '<div class="lbl">The impact</div><div class="tiles">' + heads.map((c, j) => tile(c, j === 0 ? 'hero' : j === 1 ? 'tall' : '')).join('') + '</div>' + (inv.moneyNote ? '<div class="money">' + esc(inv.moneyNote) + '</div>' : '<div style="height:8px"></div>') : '';
        const target = '<div class="lbl">Primary target</div><div class="target"><div class="tgi">' + glyph('target', 28, '#ffffff') + '</div><div><div class="t d">' + esc(inv.target.title) + '</div><div class="w">' + p(inv.target.why) + '</div></div></div>';
        const acts = '<div class="lbl">Top three actions</div><div class="acts">' + inv.actions.slice(0, 3).map((a, j) => '<div class="act"><div class="num d">' + (j + 1) + '</div><div>' + esc(a.text) + '</div><div class="who">' + pill(a.owner) + pill(a.due, 'By ') + '</div></div>').join('') + '</div>';
        return wrap('Executive summary', (o.moneyFirst ? impact + problem : problem + impact) + target + acts);
      }
      case 'flow':
        return wrap('The flow, and where the problems are', flowSvg(inv, BODY_W, 860, targetStage) + '<div class="key">Each card is a problem, at the stage where it was seen:' + (['high', 'medium', 'low', 'open'] as const).map(s => '<span><i style="background:' + SEVERITY_COLOUR[s] + '"></i>' + esc(SEVERITY_WORD[s].replace(/ —.*$/, '')) + '</span>').join('') + '</div>');
      case 'findings': {
        let last = '';
        const body = (pg.findings ?? []).map(f => {
          const st = stageOf(inv, f.stage);
          const opens = f.stage !== last; last = f.stage;
          const k = st ? inv.stages.indexOf(st) + 1 : 0;
          return (opens && st ? '<div class="stage">' + iconTile(st.icon, 40) + '<div><div class="s1">Stage ' + k + (st.floor ? ' · ' + esc(st.floor) : '') + '</div><div class="s2 d">' + esc(st.name) + '</div></div><div class="rule"></div></div>' : '') + findingHtml(inv, i, f, !!o.photosLarge, !!o.concise);
        }).join('');
        return wrap('Findings by stage' + (pg.continued ? ' (continued)' : ''), body);
      }
      case 'impact':
        return wrap('Impact — every number worked' + (pg.continued ? ' (continued)' : ''), (pg.continued ? '' : (heads.length ? '<div class="heroes">' + heads.slice(0, 3).map(c => tile(c)).join('') + '</div>' : '') + '<p class="lead">Every figure is worked by the app’s code, never by the AI: the working, the formula, and each input with its source. One estimated input makes the result an <span class="tag e">ESTIMATE</span>. Assumptions are listed with the key points.</p>') + (pg.calcs ?? []).map(calcHtml).join(''));
      case 'compare':
        return wrap('Side by side' + (pg.continued ? ' (continued)' : ''), (pg.tables ?? inv.comparisons).map(t => '<h3 class="d">' + esc(t.title) + '</h3><div class="tbl"><table><tr><th></th>' + t.columns.map(c => '<th>' + esc(c) + '</th>').join('') + '</tr>' + t.rows.map(r => '<tr><td>' + esc(r.label) + '</td>' + r.cells.map(c => '<td>' + (c === 'ESTIMATE' ? sourceTag('estimated') : esc(c)) + '</td>').join('') + '</tr>').join('') + '</table></div>' + (t.note ? '<div class="cap-read">' + glyph('meaning', 20, C.accent) + '<div>' + p(t.note) + '</div></div>' : '') + '<div style="height:18px"></div>').join(''));
      case 'chain':
        return wrap('Cause and effect', '<p class="lead">What goes wrong early is carried down the line, even where the later settings look right.</p>' + chainSvg(inv.chain, BODY_W, inv.chainResult, iconNamed(inv)));
      case 'attack': {
        const exp = inv.target.expected.map(id => calcOf(inv, id)).filter((c): c is Calc => !!c);
        const stakes = exp.map(c => '<div class="stake' + (c.source === 'estimated' ? ' e' : '') + '"><div class="v d">' + esc(fmt(c.result, c.dp)) + ' <small>' + esc(c.unit) + '</small></div><div class="l">' + esc(c.label) + ' ' + sourceTag(c.source) + '</div></div>').join('')
          + (inv.target.expectedText?.length ? '<div class="stake txt">' + esc(inv.target.expectedText.join(' ')) + '</div>' : '');
        return '<section class="page attack" data-kind="attack"><div class="top">' + coverArt(PAGE.w, POSTER_TOP) + '<div class="kick">' + esc(PRODUCT.mark) + ' · ONE-PAGE HANDOUT</div><h1 class="d">Where we attack</h1><div class="sub">' + esc(inv.area) + ' · ' + esc(inv.date) + ' · ' + esc(inv.title) + '</div></div>'
          + '<div class="body"><div class="target"><div class="tgi">' + glyph('target', 34, '#ffffff') + '</div><div><div class="lbl" style="color:#9a3412">Primary target</div><div class="t d">' + esc(inv.target.title) + '</div><div class="w">' + p(inv.target.why) + '</div></div></div>'
          + (stakes ? '<div class="lbl">What is at stake</div><div class="stakes">' + stakes + '</div>' : '')
          + stripSvg(inv.stages, BODY_W, targetStage)
          + '<div class="lbl" style="margin-top:16px">Actions</div><div class="acts">' + inv.actions.map((a, j) => '<div class="act"><div class="num d">' + (j + 1) + '</div><div><div class="st">' + esc(a.stage ? stageOf(inv, a.stage)?.name ?? a.stage : '') + '</div><div class="tx">' + esc(a.text) + '</div></div><div class="who">' + pill(a.owner) + pill(a.due, 'By ') + '</div></div>').join('') + '</div>'
          + '<div class="standalone">This sheet stands on its own. Every number on it is worked in full in the report (Impact, page ' + numberOf('impact') + ').</div></div><div style="padding:0 ' + PAGE.pad + 'px 30px">' + foot(inv, n, N) + '</div></section>';
      }
      case 'points': {
        const kp = o.concise ? inv.keyPoints.slice(0, 5) : inv.keyPoints;
        return wrap('Key points', '<div class="kp">' + kp.map((k, j) => '<div><b class="d">' + (j + 1) + '</b><span>' + esc(k) + '</span></div>').join('') + '</div>'
          + (inv.openItems.length ? '<div class="lbl">Still open — to find out</div><div class="openp"><ul>' + inv.openItems.map(k => '<li>' + esc(k) + '</li>').join('') + '</ul></div>' : '')
          + (inv.assumptions.length ? '<div class="lbl">Assumptions</div><ul class="sm">' + inv.assumptions.map(k => '<li>' + esc(k) + '</li>').join('') + '</ul>' : '')
          + '<div class="made">Made with ' + esc(PRODUCT.mark) + '. The structure, the layout, every sum and every drawing are the app’s code; the words come from what was said and photographed on the walk. Nothing is added that was not said, read or worked.</div>');
      }
      case 'appendix':
        return wrap('Appendix — the photos' + (pg.continued ? ' (continued)' : ''), '<div class="ap">' + (pg.photos ?? []).map((ph, j, all) => photoCell(inv, i.images, ph, false, photoRowHeight(all.slice(j - (j % 2), j - (j % 2) + 2), false))).join('') + '</div>');
    }
  });
  const html = '<!doctype html><html lang="en-GB"><head><meta charset="utf-8"><title>' + esc(inv.title) + '</title><style>' + fontFaces(i.fonts) + CSS + '</style></head><body>' + pages.join('') + '</body></html>';
  return { html, plan };
}
