import { chartSvg } from '../lib/data/chartSvg';
import { labelSaid } from '../lib/data/outputs';
import type { FilmScene } from './lessonFilm';

const esc = (s: string) => s.replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c] as string);
const metadata = '<script type="application/json" id="luna-film-data">';

function chartScene(chart: NonNullable<FilmScene['chart']>): string {
  const { spec, series, mainLabel, compareLabel, source } = chart;
  // Pies cannot encode signed values, a target or a comparison. A signed Pareto cannot show a cumulative share.
  const signed = series.values.some(v => v !== null && v < 0);
  const bars = (spec.type === 'pie' && (signed || !!series.compare || spec.target !== undefined)) || (spec.type === 'pareto' && signed);
  const drawing = bars ? { ...spec, type: 'bar' as const } : spec;
  const picture = (animated: boolean) => 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(chartSvg(drawing, series, { mainLabel, compareLabel, animated }));
  const number = (v: number | null) => v === null ? 'Not recorded' : String(v) + (series.unit === '%' ? '%' : series.unit ? ' ' + series.unit : '');
  const rows = series.labels.map((label, i) => '<tr><th scope="row">' + esc(labelSaid(label)) + '</th><td>' + esc(number(series.values[i])) + '</td>' +
    (series.compare ? '<td>' + esc(number(series.compare[i] ?? null)) + '</td>' : '') + '</tr>').join('');
  return '<figure><img alt="' + esc(spec.title) + '" src="' + esc(picture(false)) + '" data-motion="' + esc(picture(true)) + '">' +
    '<figcaption>' + [bars ? 'Shown as bars so every value can be read on the same scale' : '', spec.xLabel, spec.yLabel || series.measure, spec.target === undefined ? '' : (spec.targetLabel || 'Target') + ' ' + number(spec.target)]
      .filter((label): label is string => !!label).map(esc).join(' · ') + (source ? '<br>Source · ' + esc(source) : '') + (spec.note ? '<br>' + esc(spec.note) : '') + '</figcaption></figure>' +
    '<details><summary>Chart values (' + rowsCount(series.labels.length) + ')</summary><div class="scroll"><table><thead><tr><th scope="col">' + esc(spec.xLabel || 'Category') +
    '</th><th scope="col">' + esc(mainLabel) + '</th>' + (series.compare ? '<th scope="col">' + esc(compareLabel || 'Comparison') + '</th>' : '') +
    '</tr></thead><tbody>' + rows + '</tbody></table></div></details>' + series.notes.map(note => '<p class="note">' + esc(note) + '</p>').join('');
}
const rowsCount = (n: number) => n + (n === 1 ? ' row' : ' rows');

const controls = `
const q = id => document.getElementById(id);
const scenes = [...document.querySelectorAll('.scene')];
const play = q('play'), voice = q('voice'), count = q('count');
const speech = window.speechSynthesis;
const canSpeak = !!speech && typeof window.SpeechSynthesisUtterance === 'function';
voice.disabled = !canSpeak; voice.checked = canSpeak;
if (!canSpeak) q('voice-note').textContent = 'Narration unavailable. Captions are available.';
let i = 0, playing = false, finished = false, remaining = 0, started = 0, timer, guard, utterance = null;
function update() {
  scenes.forEach((s, n) => { s.hidden = n !== i; });
  play.textContent = playing ? 'Pause' : finished ? 'Replay' : 'Play';
  q('previous').disabled = i === 0; q('next').disabled = i === scenes.length - 1;
  count.textContent = 'Scene ' + (i + 1) + ' of ' + scenes.length;
}
function clearClocks() { clearTimeout(timer); clearTimeout(guard); timer = guard = undefined; }
function cancelVoice() {
  if (!utterance) return;
  utterance.onend = utterance.onerror = utterance.onstart = null; utterance = null; speech.cancel();
}
function display(n) {
  clearClocks(); cancelVoice(); i = n; remaining = 0; finished = false;
  const img = scenes[i].querySelector('img');
  if (img && playing && !window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) { img.dataset.still ??= img.getAttribute('src'); img.src = img.dataset.motion; }
  update();
}
function advance() {
  if (!playing) return;
  if(scenes[i].hasAttribute('data-question') && i+1<scenes.length){
    playing=false; remaining=0; update(); return;
  }
  if (i + 1 === scenes.length) { playing = false; finished = true; update(); return; }
  display(i + 1); schedule();
}
function silent() {
  const words = scenes[i].querySelector('.caption').textContent.trim().split(/\\s+/).length;
  remaining = remaining || Math.max(4200, words * 390 + 1100);
  started = Date.now(); timer = setTimeout(advance, remaining);
}
function schedule() {
  if (!playing) return;
  if (!voice.checked || !canSpeak) { silent(); return; }
  if (utterance) { speech.resume(); return; }
  const u = new SpeechSynthesisUtterance(scenes[i].querySelector('.caption').textContent);
  utterance = u; u.lang = 'en-GB';
  u.onend = () => { if (utterance === u) { utterance = null; clearClocks(); advance(); } };
  const fallback = () => {
    if (utterance !== u) return;
    clearClocks(); cancelVoice(); voice.checked = false; q('voice-note').textContent = 'Narration unavailable. Continuing with captions.';
    if (playing) silent();
  };
  u.onerror = fallback;
  u.onstart = () => clearTimeout(guard);
  guard = setTimeout(() => { if (!speech.speaking && !speech.paused) fallback(); }, 3500);
  try { speech.speak(u); }
  catch { fallback(); }
}
function pause() {
  if (!playing) return;
  playing = false;
  if (timer !== undefined) remaining = Math.max(1, remaining - (Date.now() - started));
  clearClocks(); if (utterance) speech.pause();
  const img = scenes[i].querySelector('img');
  if (img && img.dataset.still) img.src = img.dataset.still;
  update();
}
play.onclick = () => {
  if (playing) { pause(); return; }
  playing = true; if (finished) display(0); else update();
  const img = scenes[i].querySelector('img');
  if (img && !window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) { img.dataset.still ??= img.getAttribute('src'); img.src = img.dataset.motion; }
  schedule();
};
function browse(n) { pause(); display(n); }
q('previous').onclick = () => browse(i - 1); q('next').onclick = () => browse(i + 1);
voice.onchange = () => { clearClocks(); cancelVoice(); remaining = 0; q('voice-note').textContent = ''; if (playing) schedule(); };
document.querySelectorAll('details').forEach(d => d.addEventListener('toggle', () => { if (d.open && scenes[i].contains(d)) pause(); }));
document.addEventListener('visibilitychange', () => { if (document.hidden) pause(); });
window.addEventListener('pagehide', () => { pause(); cancelVoice(); });
update();
`;

export function filmDocument(title: string, scenes: FilmScene[]): string {
  const data = JSON.stringify({ title, scenes }).replace(/</g, '\\u003c');
  const body = scenes.map((s, i) => '<section class="scene"' + (s.lesson?' data-lesson':'') + (s.pauseForAnswer?' data-question':'') + (i ? ' hidden' : '') + '><p class="k">' + esc(s.kicker) + '</p><h1>' + esc(s.title) + '</h1>' +
    (s.figure ? '<p class="fig">' + esc(s.figure) + '</p>' : '') + (s.body ? '<p>' + esc(s.body) + '</p>' : '') +
    (s.chart ? chartScene(s.chart) : '') + '<p class="caption">' + esc(s.say) + '</p>' +
    (s.pauseForAnswer && i+1<scenes.length?'<p class="prompt">Pause for the team. Choose Next when you are ready.</p>':'') + '</section>').join('');
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src data:; style-src 'unsafe-inline'; script-src 'unsafe-inline'; base-uri 'none'; form-action 'none'"><title>${esc(title)}</title><style>
*{box-sizing:border-box}body{margin:0;background:#091720;color:#eff7f7;font:1.05rem/1.5 system-ui,sans-serif}main{margin:auto;max-width:62rem;padding:clamp(1rem,4vw,3rem);overflow-wrap:anywhere}h1,.fig{line-height:1.12;margin:.35em 0;font-size:clamp(1.65rem,5vw,3rem)}.fig{font-size:clamp(1.4rem,4vw,2.2rem)}.k,figcaption,.note,summary{color:#a7ded4}.caption{border-top:1px solid #36525b;padding-top:.8rem}.controls{display:flex;align-items:center;flex-wrap:wrap;gap:.55rem;margin-bottom:1.4rem}.controls button,summary,.voice{min-height:44px}.controls button{border:1px solid #5b757d;color:inherit;background:transparent;border-radius:.5rem;padding:.4rem .75rem;font:inherit}.controls #play{background:#9ff0df;color:#0c2426;font-weight:700}.controls button:disabled{opacity:.42}.voice,summary{display:inline-flex;align-items:center;gap:.35em;cursor:pointer}.voice input{width:1.2rem;height:1.2rem}button:focus-visible,input:focus-visible,summary:focus-visible{outline:3px solid #ffb457;outline-offset:2px}figure{margin:1rem 0}figure img{display:block;width:100%;height:auto;background:white}figcaption,.note,#voice-note{font-size:.9rem}.scroll{overflow:auto}table{width:100%;border-collapse:collapse}th,td{text-align:left;vertical-align:top;border-bottom:1px solid #36525b;padding:.45em}.scene[hidden]{display:none}
[data-lesson]{margin-top:1.5rem;padding:clamp(1rem,4vw,2.4rem);border:1px solid #2b6269;border-radius:1.25rem;background:linear-gradient(125deg,#163b46,#0b222e)}
[data-lesson] .caption{font-size:clamp(1.1rem,2.7vw,1.7rem);line-height:1.5;color:#e9fffe}
[data-lesson] .k{font-weight:650;letter-spacing:.03em}
[data-question]{border-color:#e2ba6d}.prompt{color:#ffda91;font-weight:650}
@media(prefers-reduced-motion:no-preference){[data-lesson]:not([hidden]){animation:arrive .3s ease-out}@keyframes arrive{from{opacity:.4;transform:translateY(.4rem)}}}
</style></head><body><main><div class="controls" role="group" aria-label="Film controls"><button id="play" type="button">Play</button><button id="previous" type="button">Previous</button><button id="next" type="button">Next</button><label class="voice"><input id="voice" type="checkbox">Narration</label><span id="count" aria-live="polite"></span></div><p id="voice-note" role="status"></p>${body}</main>${metadata}${data}</script><script>${controls}</script></body></html>`;
}


const object = (x: unknown): x is Record<string,unknown> => typeof x === 'object' && x !== null && !Array.isArray(x);
const text = (x: unknown): x is string => typeof x === 'string';
const number = (x: unknown): x is number => typeof x === 'number' && Number.isFinite(x);
const strings = (x: unknown) => Array.isArray(x) && x.every(text);
const readings = (x: unknown, length: number) => Array.isArray(x) && x.length === length && x.every(v => v === null || number(v));
function isScene(x: unknown): x is FilmScene {
  if (!object(x) || ![x.title,x.kicker,x.figure,x.body,x.say].every(text)) return false;
  if (![x.lesson,x.pauseForAnswer].every(v=>v===undefined||typeof v==='boolean'))return false;
  if (x.chart === undefined) return true;
  if (!object(x.chart)) return false;
  const { spec, series, mainLabel, compareLabel, source } = x.chart;
  if (!object(spec) || !object(series) || !text(mainLabel) || ![compareLabel,source].every(v => v === undefined || text(v))) return false;
  if (!text(spec.type) || !['bar','column','line','pie','pareto'].includes(spec.type) ||
      !text(spec.title) || !text(spec.resultId) || !number(spec.measure) ||
      ![spec.unit,spec.note,spec.xLabel,spec.yLabel,spec.targetLabel,spec.compareLabel].every(v => v === undefined || text(v)) ||
      !(spec.target === undefined || number(spec.target))) return false;
  return Array.isArray(series.labels) && strings(series.labels) && readings(series.values, series.labels.length) &&
    (series.compare === undefined || readings(series.compare, series.labels.length)) &&
    text(series.measure) && text(series.unit) && strings(series.notes) && (series.finding === undefined || text(series.finding));
}
const scenesOf = (x: unknown): x is FilmScene[] => Array.isArray(x) && x.length > 0 && x.every(isScene);

// Older films had no stored format. Match the complete shipped template, excluding its two data slots.
const legacyTemplate = '8180a857dd29183abe61a296e940c0254f766fd6e986d4e3fc8d9490574ab882';
export async function savedFilmPreview(html: string, format?: import('./htmlArtifacts').HtmlArtifact['format']): Promise<string | undefined> {
  try {
    if (format === 'lesson-film') {
      const start = html.indexOf(metadata);
      if (start < 0) return;
      const from = start + metadata.length, end = html.indexOf('</script>', from);
      if (end < from) return;
      const data: unknown = JSON.parse(html.slice(from, end));
      if (object(data) && text(data.title) && scenesOf(data.scenes)) return filmDocument(data.title, data.scenes);
    } else if (!format && html.includes('<div class="dots" id="dots">') && crypto.subtle) {
      const open = '<script>const scenes=';
      const start = html.indexOf(open), end = html.lastIndexOf(';let i=0,t=0;');
      const title = /<title>([^<>]*)<\/title>/.exec(html);
      if (!title || start < 0 || end < start) return;
      const from = start + open.length;
      const template = (html.slice(0, from) + html.slice(end)).replace(title[0], '<title></title>');
      const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(template));
      if (Array.from(new Uint8Array(hash), b => b.toString(16).padStart(2,'0')).join('') !== legacyTemplate) return;
      const scenes: unknown = JSON.parse(html.slice(from, end));
      if (scenesOf(scenes)) return filmDocument(title[1].replace(/&#39;/g, "'"), scenes);
    }
  } catch { /* Invalid or incomplete data stays in the ordinary, script-disabled document preview. */ }
}
