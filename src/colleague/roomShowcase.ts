import { proceduresOf } from '../lib/manual/manual';
import { reportHtml, reportHtmlDocument } from '../lib/data/reportHtml';
import type { ConvReport } from '../lib/data/outputs';
import { saveRoomArtifact } from './htmlArtifacts';
import type { RoomDemo } from './roomDemo';

export const sourceFile = 'shift-instruction.txt';
export async function makeShowcaseSop(session: string) {
  const res = await fetch('/demo/' + sourceFile);
  if (!res.ok) throw Error('Sample document unavailable');
  const source = await (await res.blob()).text();
  const procedure = proceduresOf([source])[0];
  if (!procedure) throw Error('The sample has no numbered procedure');
  const at = Date.now();
  const report: ConvReport = {
    id: session + '-sop',
    title: 'Shift handover SOP · demo draft',
    form: 'report',
    version: 1,
    at,
    updated: at,
    sections: [
      {
        id: 'source',
        kind: 'summary',
        heading: 'Source',
        text: sourceFile + ' · page 1 · review before use',
      },
      ...procedure.steps.map((step) => ({
        id: 'step-' + step.n,
        kind: 'text' as const,
        heading: 'Step ' + step.n,
        text: step.text + ' (p. ' + step.page + ')',
      })),
    ],
  };
  const html = await reportHtml({
    report,
    results: new Map(),
    charts: new Map(),
    printed: 'Luna demonstration',
  }).text();
  return { source, procedure, report, html };
}

export type Kpi = 'Downtime' | 'Good output';
export const trackerSeries = (metric: Kpi, extra: boolean) =>
  metric === 'Downtime' ? (extra ? [33, 25, 20, 16] : [33, 25, 20]) : extra ? [91, 93, 94, 96] : [91, 93, 94];
export type TrackerReadings = Record<Kpi, number[]>;
export function validTracker(value: unknown): value is TrackerReadings {
  if (!value || typeof value !== 'object') return false;
  return (['Downtime', 'Good output'] as const).every((key) => {
    const arr = (value as Partial<TrackerReadings>)[key];
    return (
      Array.isArray(arr) &&
      arr.length > 0 &&
      arr.length <= 1000 &&
      arr.every(
        (v) => typeof v === 'number' && Number.isFinite(v) && v >= 0 && (key !== 'Good output' || v <= 100),
      )
    );
  });
}
export function trackerHtml(metric: Kpi, extra: boolean, kept?: TrackerReadings, embedded = false) {
  // This file works independently when downloaded. Input values remain local to the file session.
  const data = { metric, extra };
  const series = kept ?? {
    Downtime: trackerSeries('Downtime', extra && metric === 'Downtime'),
    'Good output': trackerSeries('Good output', extra && metric === 'Good output'),
  };
  const unit = metric === 'Downtime' ? ' min' : '%';
  const points = series[metric].slice(-6);
  const initialBars = points
    .map(
      (n, i) =>
        '<div>' +
        n +
        unit +
        '<i style="height:' +
        (n / Math.max(1, ...points)) * 65 +
        'px"></i><span>W' +
        (series[metric].length - points.length + i + 1) +
        '</span></div>',
    )
    .join('');

  const html = `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; form-action 'none'; base-uri 'none'">
<title>Weekly KPI tracker · demo</title><style>*{box-sizing:border-box}body{margin:0;padding:clamp(12px,3vw,28px);background:#f2fbfa;color:#102e40;font:16px system-ui}h2,p{margin:0 0 .4rem}label{font-size:.9rem}select,button,input{font:inherit;max-width:100%;padding:.4rem;border-radius:6px;border:1px solid #557780;background:white;color:#17364a}.plot{display:flex;align-items:flex-end;gap:1em;height:105px;margin:1em 0}.plot div{display:grid;align-content:end;gap:3px;flex:1;text-align:center;font-size:.8rem}.plot i{background:#007f83;border-radius:3px;display:block}form{display:flex;flex-wrap:wrap;gap:.5rem;align-items:center}input{width:5rem}output{font-weight:700}button{cursor:pointer}</style>
<h2>Weekly KPI tracker</h2><p>Demo readings · <output id="current">${points[points.length - 1]}${unit} latest</output></p>
<label>Measure <select id="metric"><option>Downtime</option><option>Good output</option></select></label><div class="plot" id="plot" aria-label="Weekly readings">${initialBars}</div><noscript>Download the HTML file to enter a new reading.</noscript>
<form id="form"><label>New weekly reading <input id="reading" required type="number" min="0" step="any"></label><button>Add reading</button></form>
<script>const initial=${JSON.stringify(data)},series=${JSON.stringify(series)};
const m=document.querySelector('#metric'),p=document.querySelector('#plot'),v=document.querySelector('#reading');m.value=initial.metric;
function draw(){const a=series[m.value],unit=m.value==='Downtime'?' min':'%';v.max=m.value==='Good output'?'100':'';document.querySelector('#current').textContent=a[a.length-1]+unit+' latest';p.replaceChildren();a.slice(-6).forEach((n,i,b)=>{const col=document.createElement('div'),bar=document.createElement('i'),lab=document.createElement('span');bar.style.height=(n/Math.max(1,...b)*65)+'px';lab.textContent='W'+(a.length-b.length+i+1);col.append(String(n)+unit,bar,lab);p.append(col)});}
function report(){if(parent!==window)parent.postMessage({kind:'demo-kpi-edit',metric:m.value,series},'*')}m.onchange=()=>{draw();report()};document.querySelector('#form').onsubmit=e=>{e.preventDefault();if(!v.value||!v.checkValidity())return;series[m.value].push(Number(v.value));v.value='';draw();report()};draw();</script></html>`;
  return embedded
    ? html
        .replace(/<script>[\s\S]*?<\/script>/g, '')
        .replace(/<label>Measure[\s\S]*?<\/label>/, '')
        .replace(/<form[\s\S]*?<\/form>/, '')
        .replace(/<noscript>[\s\S]*?<\/noscript>/, '')
    : html;
}
export async function saveShowcaseTracker(state: RoomDemo) {
  const at = Date.now();
  const report: ConvReport = {
    id: state.session + '-tracker',
    title: 'Weekly KPI tracker · demo',
    version: 1,
    at,
    updated: at,
    form: 'report',
    sections: [],
  };
  await saveRoomArtifact(
    report,
    trackerHtml(state.editedMetric ?? state.kpi, state.extraReading, state.readings),
  );
}

export function savedTrackerData(html: string) {
  const match = html.match(/<script>const initial=(\{[^\n]*?\}),series=(\{[^\n]*\});/);
  if (!match) return;
  try {
    const { metric } = JSON.parse(match[1]);
    const readings: unknown = JSON.parse(match[2]);
    if ((metric === 'Downtime' || metric === 'Good output') && validTracker(readings))
      return { metric: metric as Kpi, readings };
  } catch {
    return;
  }
}

/** The room example uses the same renderer and the same readings as the editable tracker. */
export async function handoverBoard(readings: TrackerReadings) {
  const {Downtime:minutes}=readings;
  // The tracker keeps the two weekly series independently. A posted output
  // without the corresponding downtime return does not mean zero stops.
  const weeks = Math.max(minutes.length, readings['Good output'].length);
  const missing = weeks - minutes.length;
  const id='demo-stops';
  const result:import('../lib/data/outputs').DataResult={
    id,title:'Recorded downtime',at:0,source:{id,kind:'workbook',name:'Sample shift log'},
    query:{groupBy:['Week'],measures:[{column:'Downtime minutes',op:'sum'},{op:'count'}]},
    result:{sheet:'Weekly stops',groupBy:['Week'],measures:['sum of Downtime minutes','rows'],
      totals:[minutes.reduce((sum,n)=>sum+n,0),weeks],rowsMatched:weeks,rowsScanned:weeks,
      groupsTotal:weeks,groups:Array.from({length:weeks},(_,i)=>({key:['Week '+(i+1)],values:[minutes[i] ?? null,1],rows:1,refs:[]})),
      notes:missing ? ['Check the weeks with recorded output and no stop log.'] : [],
      skipped:missing ? [{measure:'sum of Downtime minutes',count:missing,refs:[]}] : []}
  };
  return reportHtmlDocument({dashboard:true,printed:'Room demonstration',charts:new Map(),results:new Map([[id,result]]),
    report:{id:'demo-handover',title:'Weekly downtime review',at:0,updated:0,version:1,form:'report',
      sections:[{id:'stops',kind:'table',heading:'Downtime by week',resultId:id,evidence:[id]}]},
    pages:[{name:'Shift handover',results:[id],films:['e09'],layout:'briefing',steps:['Review weekly stops','Check the shift log','Agree the next observation']}]});
}
