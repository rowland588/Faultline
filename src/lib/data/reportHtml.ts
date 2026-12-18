import { leanReading } from './leanReading';
import { paperPlots, paperPlotsHtml } from './paperPlots';
import { FACTORY_SCIENCE } from '../../colleague/filmLibrary';
import type { BoardPage } from '../../colleague/dashboardComposition';
import { coverArt } from './investigation/drawings';
import { lessonReading } from './learningMap';
/* A Luna report or presentation as a self-contained HTML file. The report's kept sections,
 * results and chart SVGs are the only content: no model-written markup, remote assets or scripts. */
import guideStyles from './guideFigures.css?inline';
import { comparisonHtml, comparisonTable, guideAside, guideFigure, guideSectionFigure, guideFigureHtml } from './guideFigures';
import mediaStyles from './presentationMedia.css?inline';
import { chartMedia, processMedia } from './presentationMedia';
import { dashboardStatuses, type DashboardTargets } from './dashboardTargets';
import { dashboardViews, dashboardSectionResults } from './dashboardViews';
import dashboardViewStyles from './dashboardViews.css?inline';
import { operationsReview } from './operationsReview';
import { dashboardGap, dashboardCoverageKeys, dashboardMeasures, dashboardFinding, dashboardValue, lossContribution } from './dashboardAnalysis';
import { chartSvg } from './chartSvg';
import type { PhotoImage } from './reportPhotos';
import { calcsHtml, extrasHtml, lookStyles, severityHtml } from './reportLookHtml';
import { documentLabel, textDocument, chartNow, evidenceSaid, seriesOf, seriesSaid, SECTION_WORD, type Chart, type ConvReport, type DataResult, type ReportSection } from './outputs';

export interface StudySlide { svg: string; caption?: string; why?: string; source?: string }
export interface HtmlReportInputs {
  dashboard?: boolean;
  pages?: readonly BoardPage[];
  targets?: DashboardTargets;
  report: ConvReport;
  results: ReadonlyMap<string, DataResult>;
  charts: ReadonlyMap<string, Chart>;
  pictures?: ReadonlyMap<string, StudySlide>;
  /** The pictures of the photos a section carries, by the photo's key (lib/data/reportPhotos) — in the file as data:, nothing remote. */
  images?: ReadonlyMap<string, PhotoImage>;
  by?: string;
  printed: string;
  /** Said on a dashboard so a saved file names the slice it was built from. No script is added. */
  slice?: { caption?: string; empty?: boolean };
}

const esc = (s: unknown): string => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
const value = (v: number | string | null): string => v === null ? 'not recorded' : typeof v === 'number' ? v.toLocaleString('en-GB', { maximumFractionDigits: 20 }) : String(v);
const prose = (s: string): string => s.split(/\n\s*\n/).filter(Boolean).map(p => `<p>${esc(p.trim()).replace(/\n/g, '<br>')}</p>`).join('');
function documentProse(text: string): string {
  const blocks: string[] = [];
  let kind = '', lines: string[] = [];
  const flush = () => {
    if (lines.length) blocks.push(kind === 'p' ? prose(lines.join('\n')) : `<${kind}>${lines.map(line => `<li>${esc(line)}</li>`).join('')}</${kind}>`);
    lines = [];
  };
  for (const line of text.split('\n')) {
    const item = /^\s*(?:([-*•])|\d+[.)])\s+(.+)$/.exec(line);
    const next = item ? (item[1] ? 'ul' : 'ol') : 'p';
    if (!line.trim() || next !== kind) flush();
    if (line.trim()) { kind = next; lines.push(item ? item[2] : line); }
  }
  flush();
  return blocks.join('');
}
const table = (head: string[], rows: (number | string | null)[][]): string => `<div class="table-scroll"><table><thead><tr>${head.map(h => `<th scope="col">${esc(h)}</th>`).join('')}</tr></thead><tbody>${rows.map(row => `<tr>${row.map(c => `<td>${esc(c === null ? 'not recorded' : c)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;

function sceneNavigation(previous: string, next: string, nextLabel: string): string {
  return `<nav class="lm-nav" aria-label="Presentation navigation"><a href="#contents">Contents</a><div>${previous === 'contents' ? '' : `<a href="#${previous}">Previous</a>`}<a class="lm-next" href="#${next}">${nextLabel} →</a></div></nav>`;
}

/** A section's photos as figures: the picture (or, where it is not on this device, the words saying so), when it was taken, the caption and what was read from it. */
export function photosHtml(photos: readonly import('./outputs').ReportPhoto[], images?: ReadonlyMap<string, PhotoImage>): string {
  const time = (at: number) => new Date(at).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
  return '<div class="walk-photos">' + photos.map((p, n) => {
    const img = images?.get(p.blobKey);
    const picture = img ? `<img src="${img.dataUrl}" width="${img.width}" height="${img.height}" alt="${esc(p.caption || 'Photo ' + (n + 1))}">` : '<p class="check">The picture is not on this device, so it is not shown here.</p>';
    return `<figure class="walk-photo">${picture}<figcaption><b>Photo ${p.n ?? n + 1}${p.enlarged ? ', enlarged' : ''} · ${esc(time(p.at))}</b>${p.caption ? ' — ' + esc(p.caption) : ''}${p.read ? `<span class="read">Read from it: ${esc(p.read)}</span>` : ''}</figcaption></figure>`;
  }).join('') + '</div>';
}

function sectionHtml(s: ReportSection, i: HtmlReportInputs, n: number, hasSources: boolean, topics = ''): string {
  const illustration = i.dashboard || i.report.look ? undefined : guideSectionFigure(i.report, s);
  const written = !i.dashboard && textDocument(i.report);
  const aside = written && guideAside(s.heading);
  const group = written ? i.report.sections.filter(sec => guideAside(sec.heading) === !!aside) : i.report.sections;
  const label = aside ? 'Reading' : written ? (i.report.purpose === 'training' ? 'Lesson' : 'Section') : SECTION_WORD[s.kind];
  const comparison = s.kind === 'text' ? comparisonTable(s.text) : undefined;
  const reading=!i.dashboard && textDocument(i.report) ? lessonReading(i.report,s) : undefined;
  const graphic=illustration ? guideFigureHtml(illustration) : '';
  const body = comparison && illustration?.map ? '' : comparison ? comparisonHtml(comparison)+paperPlotsHtml(paperPlots(s.heading,comparison),esc) : s.kind === 'text' && s.text && !i.dashboard && textDocument(i.report) ? documentProse(s.text) : s.kind === 'process' ? processMedia(s.text ?? '') : s.text ? prose(s.text) : '';
  const shots=s.photos?.length ? photosHtml(s.photos, i.images) : '';
  const point=!i.dashboard&&!comparison&&leanReading(i.report,s);
  const message=point ? '<p class="lg-key"><strong>'+esc(point.first)+'</strong></p>'+documentProse(point.detail) : body;
  const lesson=shots ? shots : reading ? documentProse(reading.lead)+graphic+'<details class="lg-reading"><summary>Detail and examples</summary>'+documentProse(reading.detail)+'</details>' : graphic+message;
  const check = s.unbacked?.length ? `<p class="check">Check this: ${esc(s.unbacked.join(', '))} — not in the results this section rests on.</p>` : '';
  const view = s.kind === 'recommendation' ? `<p class="view">A recommendation — ${s.by === 'person' ? 'your' : 'Luna’s'} view, not a finding.</p>` : '';
  let extra = '';
  if (s.kind === 'chart' && s.studyId && s.picture) {
    const pic = i.pictures?.get(`${s.picture}:${s.studyId}`);
    if (!pic?.svg) extra = `<p class="check">${esc(pic?.why || 'That study is not on this device. Its picture is not replaced with a different graph.')}</p>`;
    else extra = `<figure class="chart">${pic.svg}<figcaption>${pic.caption ? `<p>${esc(pic.caption)}</p>` : ''}${pic.source ? `<p>Source · ${esc(pic.source)}</p>` : ''}</figcaption></figure>`;
  } else if (s.kind === 'chart' && s.chartId) {
    const c = i.charts.get(s.chartId);
    if (!c) extra = '<p class="check">This chart is no longer in the conversation.</p>';
    else {
      const spec = chartNow(c);
      const ser = seriesOf(spec, i.results);
      if ('why' in ser) extra = `<p class="check">${esc(ser.why)}</p>`;
      else {
        const svg = chartSvg(spec, ser, { animated: i.dashboard || i.report.form === 'presentation', mainLabel: i.results.get(spec.resultId)?.title, compareLabel: spec.compareLabel ?? (spec.compareResultId ? i.results.get(spec.compareResultId)?.title : undefined) });
        const plotted = ser.panels?.length
          ? ser.panels.flatMap(panel => panel.labels.map((name, k) => [panel.heading || panel.columns[0]?.measure || '', name, ...panel.columns.map(col => col.values[k] === null ? 'not recorded' : `${value(col.values[k])}${col.unit === '%' ? '%' : col.unit ? ` ${col.unit}` : ''}`)]))
          : ser.labels.map((name, k) => [name, ser.values[k] === null ? 'not recorded' : `${value(ser.values[k])}${ser.unit === '%' ? '%' : ser.unit ? ` ${ser.unit}` : ''}`, ...(ser.compare ? [ser.compare[k] === null ? 'not recorded' : `${value(ser.compare[k])}${ser.unit === '%' ? '%' : ser.unit ? ` ${ser.unit}` : ''}`] : [])]);
        const heads = ser.panels?.length ? ['Chart', 'Category', ...((ser.panels[0]?.columns.length ?? 1) > 1 ? ser.panels[0].columns.map(col => col.measure) : ['Value'])] : ['Category', 'Value', ...(ser.compare ? ['Comparison'] : [])];
        const count = ser.panels?.reduce((sum, panel) => sum + panel.labels.length * panel.columns.length, 0) ?? ser.labels.length;
        extra = `<figure class="chart">${svg}<figcaption>Scroll the graphic to see every category. Exact values are below.${ser.notes.map(note => `<p>${esc(note)}</p>`).join('')}<p>${esc(seriesSaid(ser))}</p></figcaption></figure><details class="values"${i.dashboard ? '' : ' open'}><summary>All plotted values (${count})</summary>${table(heads, plotted)}</details>`;
        const scene = (i.dashboard && spec.type !== 'pie' || !i.dashboard && i.report.form === 'presentation') ? chartMedia(spec, ser, i.results.get(spec.resultId)) : undefined;
        if (i.dashboard && spec.type === 'pie' && (ser.compare || ser.panels?.length || ser.values.some(n => n == null || n < 0))) {
          extra = '<p class="check">This view contains a comparison or values that cannot form pie slices. The current figures are shown below.</p>' + table(heads, plotted);
        } else if (scene) extra = `${scene}<details class="lm-details"><summary>Explore the full chart (${count})</summary>${extra}</details>`;
      }
    }
  }
  if (s.kind === 'table' && s.resultId) {
    const r = i.results.get(s.resultId);
    if (!r) extra = '<p class="check">This result is no longer in the conversation.</p>';
    else {
      const q = r.result;
      const head = [...(q.groupBy.length ? q.groupBy : ['Group']), ...q.measures];
      const rows = q.groups.map(g => [...(g.key.length ? g.key : ['All']), ...g.values.map(value)]);
      extra = `${table(head, rows)}<p class="totals">Totals across all matched rows: ${esc(q.totals.map(value).join(' · '))}.</p>${q.groupsTotal > q.groups.length ? `<p class="check">Showing ${q.groups.length} of ${q.groupsTotal} groups in the saved result. Narrow the question to inspect the others.</p>` : ''}`;
    }
  }
  /* a report with a look (lib/data/reportLookHtml): its words, worked figures, callouts, drawing, actions and photos, in that order */
  const lookTable = i.report.look && s.kind === 'text' ? comparisonTable(s.text) : undefined;
  const lookBody = i.report.look ? (s.calcs?.length && s.tiles ? calcsHtml(s.calcs, true) : '') + (lookTable ? comparisonHtml(lookTable, true) : s.text ? documentProse(s.text) : '') + extrasHtml(s, !!lookTable) + shots + check : undefined;
  const last = n + 1 === i.report.sections.length;
  const footer = i.report.form === 'presentation'
    ? sceneNavigation(n ? 's' + n : 'contents', last ? (hasSources ? 'sources' : 's1') : 's' + (n + 2), last ? (hasSources ? 'View sources' : 'Replay') : 'Next scene')
    : '<div class="slide-foot"><span>Made with Luna</span><a href="#contents">Contents ↑</a></div>';
  return `<section class="slide" data-topics="${topics}" tabindex="-1" id="s${n + 1}"><div class="slide-head"><span class="eyebrow">${esc(label)} · ${group.indexOf(s) + 1} / ${group.length}</span><h2>${esc(s.heading || label)}${severityHtml(s)}</h2>${s.stage ? '<span class="lk-stage">' + esc(s.stage) + '</span>' : ''}</div><div class="slide-body">${lookBody ?? lesson + check + view + extra}</div>${footer}</section>`;
}

function productionReviewHtml(sources:readonly DataResult[]):string {
  const review = operationsReview(sources);
  if (!review) return '';
  const header = ['Line','Actual','Plan','Actual − plan',...(review.hasStops ? ['Recorded stop minutes'] : [])];
  const rows = review.rows.map(row => [row.line,row.actual,row.plan,row.gap===0 ? 0 : -row.gap,
    ...(review.hasStops ? [row.minutes ?? 'No event recorded'] : [])]);
  const peak=Math.max(1,...review.rows.map(row=>Math.abs(row.gap)));
  const bars=review.rows.slice(0,6).map(row=>{
    const tone=row.gap>0?'bad':'good';
    const direction=row.gap>0?'below plan':row.gap<0?'above plan':'on plan';
    const text=row.gap===0?'On plan':Math.abs(row.gap).toLocaleString('en-GB')+' '+direction;
    return `<li data-tone="${tone}"><span>${esc(row.line)}</span><span class="gap-axis" aria-hidden="true"><i style="width:${50*Math.abs(row.gap)/peak}%"></i></span><b>${esc(text)}</b></li>`;
  }).join('');
  return '<section class="slide" data-operations-review aria-label="Performance against plan"><div class="slide-head"><h2>Performance against plan</h2></div><div class="slide-body"><p><strong>'+esc(review.lead)+'</strong> '+esc(review.balance)+'</p>'
    + '<figure class="plan-gaps"><figcaption>Output gap by line'+(review.rows.length>6?' · first 6 of '+review.rows.length:'')+'</figcaption><ul>'+bars+'</ul></figure>'
    + review.investigation.map(note=>'<p>'+esc(note)+'</p>').join('')
    + '<details><summary>See the figures by line</summary>'+table(header,rows)+'<p>Actual and plan are summed within the selected lines and periods.</p><p>'+esc(review.sources.join(' · '))+'</p></details></div></section>';
}

/** Native disclosures remain usable by touch, keyboard and in a downloaded snapshot. */
function metricExplorer(sources: readonly DataResult[], targets: DashboardTargets | undefined, allResults: readonly DataResult[], topics: ReturnType<typeof dashboardViews>, coverage: ReadonlySet<string>): string {
  const statuses=dashboardStatuses(allResults,targets);
  // Show one measure per subject first, then fill spare places in report order.
  const isHeadline = (key: string) => !coverage.has(key) || statuses.has(key);
  const allKeys = dashboardMeasures(sources).map(m => m.key).filter(isHeadline);
  const representatives = topics.flatMap(topic => {
    const keys = [...topic.metrics].filter(isHeadline);
    const lead = keys.find(key => statuses.get(key)?.tone === 'bad') ?? keys[0];
    return lead ? [lead] : [];
  });
  const leads = new Set([...new Set([...representatives, ...allKeys])].slice(0,4));
  const cards = sources.flatMap(result => dashboardMeasures([result]).map((metric, index) => {
    const q = result.result;
    const insight = dashboardFinding(result, index);
    const rows = q.groups.map(group => [
      ...group.key,
      dashboardValue(result, index, group.values[index]),
      group.refs.join(', ') || 'Unavailable',
    ]);
    const omitted = q.groupsTotal > rows.length
      ? `<p>Showing ${rows.length} of ${q.groupsTotal} groups.</p>` : '';
    const caveats = q.notes.map(note => `<p class="note">${esc(note)}</p>`).join('');
    const gap = dashboardGap(result, index);
    const coverageNote = gap ? '<small data-coverage-warning>' + esc(gap) + '</small>' : '';
    const status=statuses.get(metric.key);
    const signal=status ? `<span class="kpi-signal" data-tone="${status.tone}"><i aria-hidden="true"></i>${esc(status.label)}</span>` : '';
    const benchmark=status?.detail ? '<span class="kpi-basis">'+esc(status.detail)+'</span>' : '';
    return `<details class="metric-drill" data-topics="${topics.find(t=>t.metrics.has(metric.key))?.id ?? ''}"${leads.has(metric.key)?'':' data-secondary'} data-tone="${status?.tone ?? 'neutral'}" data-result="${esc(result.id)}" data-measure="${index}"><summary><span>${esc(metric.metric)}</span><strong>${esc(metric.value)}</strong>${signal}${benchmark}${coverageNote}<small>${esc(metric.source)}</small></summary><div class="metric-detail"><h3>${esc(result.title)}</h3>${insight ? '<p>' + esc(insight) + '</p>' : ''}<p>${q.rowsMatched.toLocaleString('en-GB')} matched rows · ${esc(q.measures[index])}</p>${rows.length ? table([...q.groupBy, 'Value', 'Example source cells'], rows) : ''}${omitted}${caveats}</div></details>`;
  }));
  return cards.length ? '<section class="metric-overview" aria-label="Explore measures">' + cards.join('') + '</section>' : '';
}

/** The same HTML the Download button saves, as text, so an email can attach it without a second layout. */
export function reportHtmlDocument(i: HtmlReportInputs): string {
  const written = !i.dashboard && textDocument(i.report);
  const lead = i.dashboard || i.report.look ? undefined : guideFigure(i.report);
  const used = new Set<string>();
  for (const s of i.report.sections) {
    for (const id of s.evidence ?? []) used.add(id);
    if (s.resultId) used.add(s.resultId);
    const c = s.chartId ? i.charts.get(s.chartId) : undefined;
    if (c) { const spec = chartNow(c); used.add(spec.resultId); if (spec.compareResultId) used.add(spec.compareResultId); }
  }
  const sources = [...used].map(id => i.results.get(id)).filter((r): r is DataResult => !!r);
  const nav = i.report.sections.map((s, n) => `<a href="#s${n + 1}"><span>${String(n + 1).padStart(2, '0')}</span>${esc(s.heading || SECTION_WORD[s.kind])}</a>`).join('');
  const contents = written ? '<details class="lg-index"><summary>' + (i.report.purpose === 'training' ? 'Guide contents' : 'Contents') + ' · ' + i.report.sections.length + ' sections</summary><div>' + nav + '</div></details>' : nav;
  const sourceHtml = sources.length ? `<section class="slide sources" id="sources"><div class="slide-head"><span class="eyebrow">Evidence</span><h2>What the figures rest on</h2></div><div class="slide-body">${sources.map(r => `<article><h3>${esc(r.title)}</h3><p>${esc(evidenceSaid(r))}</p>${r.result.notes.map(note => `<p class="note">${esc(note)}</p>`).join('')}</article>`).join('')}</div>${i.report.form === 'presentation' ? sceneNavigation('s' + i.report.sections.length, 's1', 'Replay') : ''}</section>` : '';
  const sliceHtml = i.dashboard && i.slice
    ? `${i.slice.caption ? `<p class="meta">${esc(i.slice.caption)}</p>` : ''}${i.slice.empty ? '<p class="check">No data in this range.</p>' : ''}`
    : '';
  const topics=i.dashboard ? dashboardViews(sources,i.pages) : [];
  const coverage = dashboardCoverageKeys(i.dashboard ? sources : []);
  const multi=topics.length>1 || !!i.pages?.length || coverage.size>0;
  const choices=multi ? [{id:'overview',label:'Overview',key:'overview'},...topics,{id:'analysis',label:'Full analysis',key:'analysis'},{id:'sources',label:'Sources',key:'sources'}] : [];
  const viewControls=multi ? '<fieldset class="dashboard-views"><legend>Dashboard view</legend>'+choices.map((c,n)=>
    '<label><input type="radio" name="dashboard-view" id="view-'+c.id+'" data-view-key="'+esc(c.key)+'"'+(n===0?' checked':'')+(c.id.startsWith('topic-')?' class="topic-choice"':'')+'>'+esc(c.label)+'</label>').join('')+'</fieldset>' : '';
  const priorities=topics.flatMap(topic=>{
    for (const r of sources) {
      for (const [index] of r.result.measures.entries()) {
        if (!topic.metrics.has(r.id+'/'+index)) continue;
        const finding=lossContribution(r,index);
        if (finding) return [{topic,finding,source:r.source.name+' › '+r.result.sheet}];
      }
    }
    return [];
  });
  const focusHtml=priorities.length ? '<section class="board-focus" aria-label="Where to look first"><h2>Where to look first</h2><div>'+priorities.map(({topic,finding,source})=>
    '<article data-topics="'+topic.id+'"><h3>'+esc(finding.metric)+'</h3><strong>'+esc(finding.percentage)+'</strong><span> · '+esc(finding.label)+'</span>'+
    '<div class="share-track" aria-hidden="true"><i style="width:'+Math.min(100,finding.share)+'%"></i></div><p>'+esc(finding.detail)+'</p>'+
    '<p>'+esc(finding.next)+'</p><small>'+esc(source)+'</small></article>').join('')+'</div></section>' : '';
  const filmOrigin='https://faultline.opexelevate.co.uk';
  const pagePanels=(i.dashboard ? i.pages ?? [] : []).map(page=>{
    const topic=topics.find(t=>t.key==='page:'+page.name);
    if (!topic) return '';
    const films=FACTORY_SCIENCE.filter(f=>page.films.includes(f.id));
    if (!films.length && !page.steps?.length && topic.results.size) return '';
    return '<section class="slide board-media" data-topics="'+topic.id+'"><h2>'+esc(page.name)+'</h2>'+
      (page.steps?.length ? '<h3>Process sequence</h3>'+processMedia(page.steps.join('\n')) : '')+
      (films.length ? films.map(f=>'<figure><figcaption>'+esc(f.title)+'</figcaption><video controls playsinline preload="none" aria-label="'+esc(f.title)+'" src="'+filmOrigin+'/factory-science/'+encodeURIComponent(f.id)+'.mp4"></video></figure>').join('')+'<small>Factory Science films need an internet connection.</small>' :
      page.steps?.length ? '' : '<p>Move a figure or add a Library film to this page by asking Luna.</p>')+'</section>';
  }).join('');
  const layoutCss=topics.map(t=>{
    const layout=i.pages?.find(p=>t.key==='page:'+p.name)?.layout;
    const root='.dashboard:has(#view-'+t.id+':checked)';
    if (layout==='briefing') return root+' .dashboard-grid{display:block;max-width:76ch;margin-inline:auto}'+root+' .dashboard-grid>.slide{margin-block:1rem}';
    if (layout==='wallboard') return root+' .metric-drill summary strong{font-size:clamp(2.8rem,7vw,6rem)}'+root+' .dashboard-grid{grid-template-columns:repeat(auto-fit,minmax(min(100%,520px),1fr))}';
    return '';
  }).join('');
  const viewCss=multi ? dashboardViewStyles+'@media screen{'+topics.map(t=>'.dashboard:has(#view-'+t.id+':checked) :is(.metric-drill,.dashboard-grid>.slide,.board-focus>article):not([data-topics~="'+t.id+'"]){display:none}').join('')+layoutCss+'}' : (i.dashboard ? dashboardViewStyles : '');
  const sections=i.report.sections.map((s,n)=>{
    const refs=dashboardSectionResults(s,i.charts);
    return sectionHtml(s,i,n,sources.length>0,topics.filter(t=>refs.some(id=>t.results.has(id))).map(t=>t.id).join(' '));
  }).join('');
  const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; img-src data:; ${pagePanels && i.pages?.some(p=>p.films.length) ? 'media-src '+filmOrigin+'/factory-science/;' : ''} script-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'"><title>${esc(i.report.title)} — Luna</title><style>
  :root{color-scheme:light;font-family:Arial,Helvetica,sans-serif;--ink:#15263a;--muted:#526174;--line:#d9e2e9;--blue:#2359bb;--coral:#db624b;--paper:#fff}*{box-sizing:border-box}html{scroll-behavior:smooth}body{margin:0;color:var(--ink);background:linear-gradient(145deg,#eaf3ff,#f7fbfa 42%,#fff5ee);font-size:16px;line-height:1.55}a{color:var(--blue)}.wrap{max-width:1100px;margin:auto;padding:22px clamp(16px,4vw,44px) 56px}.top{display:flex;justify-content:space-between;gap:12px;align-items:center;font-size:13px;font-weight:700;letter-spacing:.07em;text-transform:uppercase;color:var(--blue)}.hero{padding:clamp(44px,9vw,110px) 0 32px}.hero h1{font-size:clamp(38px,7vw,78px);line-height:1.04;letter-spacing:-.04em;max-width:850px;margin:16px 0}.meta,.intro,.eyebrow,.note{color:var(--muted)}.intro{max-width:760px}.contents{display:grid;grid-template-columns:repeat(auto-fit,minmax(210px,1fr));gap:8px;margin:12px 0 30px}.contents a{background:var(--paper);border:1px solid var(--line);border-radius:14px;padding:14px;text-decoration:none;color:var(--ink);font-weight:650}.contents a:hover,.contents a:focus-visible{border-color:var(--blue);box-shadow:0 4px 16px #2359bb22}.contents span{color:var(--coral);margin-right:10px}.slide{background:var(--paper);border:1px solid var(--line);border-radius:24px;padding:clamp(20px,4vw,42px);margin:22px 0;min-height:320px;box-shadow:0 12px 38px #18324b0c}.slide-head{border-bottom:1px solid var(--line);padding-bottom:16px}.eyebrow{font-size:12px;font-weight:800;letter-spacing:.13em;text-transform:uppercase;color:var(--blue)}h2{font-size:clamp(27px,4vw,46px);line-height:1.12;letter-spacing:-.03em;margin:9px 0}h3{font-size:19px}.slide-body{padding-top:22px}.slide-body>p{max-width:80ch;white-space:normal}.check{border-left:4px solid var(--coral);background:#fff4ee;padding:12px 15px;border-radius:8px}.view,.totals,.note{font-size:14px}.chart{margin:18px 0;overflow-x:auto}.chart svg{max-width:none;height:auto;display:block;margin:auto}.chart figcaption{font-size:13px;color:var(--muted)}.table-scroll{overflow:auto;max-width:100%}table{width:100%;border-collapse:collapse;font-size:14px}th,td{text-align:left;border-bottom:1px solid var(--line);padding:9px 11px;vertical-align:top}th{background:#f2f7fb;white-space:nowrap}.values{margin-top:18px}.values summary{cursor:pointer;color:var(--blue);font-weight:700;min-height:44px;display:flex;align-items:center}.slide-foot{display:flex;justify-content:space-between;gap:12px;margin-top:28px;padding-top:15px;border-top:1px solid var(--line);font-size:12px;color:var(--muted)}.sources article{border-bottom:1px solid var(--line);padding:8px 0}.presentation .slide{min-height:80vh;scroll-margin-top:12px}.presentation .slide:target{outline:3px solid #2359bb44}@media(prefers-reduced-motion:no-preference){.presentation .slide:target .slide-body{animation:enter .55s ease-out both}@keyframes enter{from{opacity:.35;transform:translateY(12px)}to{opacity:1;transform:none}}}@media print{html{scroll-behavior:auto}body{background:#fff}.wrap{max-width:none;padding:0}.slide{box-shadow:none;break-after:page;border-radius:0;margin:0;min-height:0}.contents a{border-radius:0}.slide-foot a{display:none}}
  ${guideStyles}
  ${mediaStyles}
  ${i.report.look ? lookStyles : ''}
  ${i.report.look === 'investigation' ? `
  .look .hero{background:#142e46 url("data:image/svg+xml,${encodeURIComponent(coverArt())}") center 30%/cover no-repeat;color:#fff;padding:clamp(26px,5vw,64px);border:0}
  .look .hero h1{max-width:19ch;color:white;line-height:1.04}.look .hero .meta,.look .hero .eyebrow{color:#d4edf1}.look .hero .lk-drawing{background:#f4f8f8;border-radius:8px;padding:8px}
  .lk-comparisons{display:grid;gap:10px}.lk-measure{background:#f0f5f6;color:#152d43;padding:16px 20px;border-radius:8px}.lk-measure h3{margin:0 0 10px;font-size:17px}
  .lk-measure dl{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,128px),1fr));gap:14px;margin:0}.lk-measure dt{font-size:13px;color:#47616e;font-weight:600}.lk-measure dd{margin:3px 0;font-size:17px;overflow-wrap:anywhere}.lk-measure svg{display:block;margin-top:6px}
  ` : ''}
  .walk-photos{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,300px),1fr));gap:14px;margin:.4em 0}.walk-photo{margin:0;break-inside:avoid;border:1px solid var(--line);border-radius:10px;padding:8px;background:var(--paper)}.walk-photo img{display:block;width:100%;height:auto;max-height:9cm;object-fit:contain;background:#fff}.walk-photo figcaption{margin-top:6px;font-size:.92em;overflow-wrap:anywhere}.walk-photo .read{display:block;margin-top:3px;color:var(--muted)}@media print{.walk-photos{display:block}.walk-photo{margin:.6em 0}.walk-photo img{max-height:8cm;width:auto;max-width:100%}}
  .document .wrap{max-width:920px}.document .hero{padding:clamp(28px,6vw,68px) 0 18px}.document .hero h1{font-size:clamp(34px,6vw,60px);overflow-wrap:anywhere}.document .slide{min-height:0}.document .slide-body{padding-top:6px;overflow-wrap:anywhere}.document .slide h2{font-size:clamp(24px,3.5vw,35px)}.document .slide-body>p{max-width:74ch}.document li+li{margin-top:.4em}
  @media print{.document .slide{break-after:auto;margin:1em 0;padding:12px;border:0}.document .slide-head{break-after:avoid}.document .slide-foot,.document nav{display:none}}
  .dashboard .wrap{max-width:1400px}.dashboard .hero{padding:clamp(20px,4vw,52px) 0 12px}.dashboard .hero h1{font-size:clamp(30px,5vw,62px);margin:.25em 0;overflow-wrap:anywhere}
  .dashboard .contents{display:flex;flex-wrap:wrap;gap:.4em}.dashboard .contents a{padding:.5em .85em;border-radius:2em}
  .dashboard [data-operations-review]{min-height:0;margin:1rem 0;padding:clamp(1rem,3vw,2rem)}.dashboard [data-operations-review] h2{font-size:clamp(1.25rem,3vw,2rem)}.dashboard [data-operations-review] summary{cursor:pointer;padding:.65rem 0}
  .metric-overview{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,240px),1fr));align-items:start;gap:.75rem;margin:1rem 0}.metric-drill{min-width:0;overflow-wrap:anywhere;background:white;border:1px solid var(--line);border-radius:12px}.metric-drill summary{position:relative;list-style:none;cursor:pointer;padding:1rem 2.6rem 1rem 1rem;display:grid;gap:.2rem;min-height:48px}.metric-drill summary::after{content:"+";position:absolute;right:1rem;top:1rem;color:var(--blue);font-size:1.5rem}.metric-drill[open] summary::after{content:"−"}.metric-drill summary:focus-visible{outline:3px solid var(--blue);outline-offset:2px}.metric-drill summary strong{font-size:clamp(1.5rem,4vw,2.5rem);line-height:1.15}.metric-drill summary small{color:var(--muted)}.metric-drill summary [data-coverage-warning]{font-weight:700;color:#864600;background:#fff1d4;padding:.3rem .45rem;border-radius:4px;overflow-wrap:anywhere}.metric-drill[open]{grid-column:1/-1}.metric-detail{padding:0 1rem 1rem}.metric-detail h3{margin:.3rem 0}.metric-detail .table-scroll{max-height:18rem}
  .dashboard-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,370px),1fr));gap:1rem;align-items:start}
  .dashboard-grid .slide{min-width:0;min-height:0;margin:0;padding:clamp(14px,2vw,25px)}.dashboard-grid h2{font-size:clamp(20px,2.6vw,33px);overflow-wrap:anywhere}
  .dashboard-grid .slide-foot{display:none}.dashboard-grid .lm-scene{max-width:100%}.dashboard-grid .slide:target{outline:2px solid var(--blue)}
  .plan-gaps{margin:1rem 0;padding:1rem;border:1px solid var(--line);border-radius:12px;background:var(--paper)}.plan-gaps figcaption{margin:0 0 .65rem;font-weight:700}.plan-gaps ul{list-style:none;padding:0;margin:0}.plan-gaps li{display:grid;grid-template-columns:minmax(8rem,1fr) 2fr minmax(8rem,1fr);gap:.7rem;align-items:center;padding:.32rem 0;font-size:.89rem}.gap-axis{display:block;position:relative;height:.85rem;background:linear-gradient(to right,transparent 49.8%,#8a96a0 50%,transparent 50.2%)}.gap-axis i{position:absolute;height:100%;left:50%;border-radius:3px;background:#14734d}.plan-gaps [data-tone=bad] i{left:auto;right:50%;background:#b6323b}.plan-gaps b{text-align:right;font-variant-numeric:tabular-nums}.plan-gaps [data-tone=bad] b{color:#92212c}.plan-gaps [data-tone=good] b{color:#125e3d}@media(max-width:600px){.plan-gaps li{grid-template-columns:1fr auto;gap:.15rem .5rem}.gap-axis{grid-row:auto;grid-column:1/-1;order:3}.plan-gaps li{margin-bottom:.4rem}}
  .metric-drill[data-tone=good]{border-top:4px solid #14734d}.metric-drill[data-tone=bad]{border-top:4px solid #b6323b}.metric-drill[data-tone=warning]{border-top:4px solid #a96909}.kpi-signal[data-tone=warning]{background:#fff0d2;color:#714700}.kpi-signal{display:inline-flex;align-items:center;justify-self:start;gap:.38rem;border-radius:999px;padding:.16rem .58rem;font-size:.82rem;font-weight:700;line-height:1.45}.kpi-signal[data-tone=good]{background:#e0f5e9;color:#125e3d}.kpi-signal[data-tone=bad]{background:#ffebea;color:#92212c}.kpi-signal[data-tone=neutral]{background:#eef1f6;color:#465267}.kpi-signal i{width:.45rem;height:.45rem;border-radius:100%;background:currentColor}.kpi-basis{font-size:.82rem;color:var(--muted);overflow-wrap:anywhere}
  .slide-body .lg-key{font-size:1.14em;line-height:1.4;padding:.55em .8em;border-inline-start:4px solid #00756c;background:#f0f7f7;color:#142f43;overflow-wrap:anywhere;break-after:avoid}\n  @media(prefers-reduced-motion:reduce){html{scroll-behavior:auto}.dashboard *, .dashboard *::before, .dashboard *::after{animation:none!important;transition:none!important}}${viewCss}</style></head><body class="${i.dashboard ? 'dashboard' : i.report.form === 'presentation' ? 'presentation' : written ? 'document' : 'report'}${i.report.look ? ' look' : ''}"><main class="wrap"${written ? ' data-guide-layout="5"' : ''}><div class="top"><span>LUNA</span><span>${esc(i.dashboard ? 'Dashboard' : i.report.form === 'presentation' ? i.report.title : written && !i.report.purpose ? 'Document' : documentLabel(i.report))}</span></div><header class="hero" id="contents" tabindex="-1"><p class="eyebrow">Made ${esc(i.printed)}${i.by ? ` · ${esc(i.by)}` : ''}</p><h1>${esc(i.report.title)}</h1>${i.report.sourceNote ? '<p class="meta">' + esc(i.report.sourceNote) + '</p>' : ''}${sliceHtml}${i.report.look && i.report.cover ? '<p class="meta">' + esc(i.report.cover.meta.join(' · ')) + '</p>' + (i.report.cover.drawing ? '<figure class="lk-drawing">' + i.report.cover.drawing.svg + '</figure>' : '') : ''}${i.dashboard || written || i.report.look ? '' : '<p class="intro">Findings use the named results. Recommendations are views. “Check this” marks a figure the saved results do not support.</p>'}</header>${viewControls}${i.dashboard ? productionReviewHtml(sources) + focusHtml + metricExplorer(sources,i.targets,i.targets ? [...i.results.values()] : sources,topics,coverage) : ''}${lead ? guideFigureHtml(lead) : ''}<nav class="contents" aria-label="Sections">${contents}${sources.length ? '<a href="#sources"><span>↗</span>Sources and method</a>' : ''}</nav>${i.dashboard ? '<div class="dashboard-grid">' + sections + pagePanels + '</div>' : sections}${sourceHtml}</main></body></html>`;
  return html;
}

export function reportHtml(i: HtmlReportInputs): Blob {
  return new Blob([reportHtmlDocument(i)], { type: 'text/html;charset=utf-8' });
}
