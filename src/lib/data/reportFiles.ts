import { editableBars } from './editableBars';
import { assignmentKind } from './assignmentPlan';
import { leanReading, readingSlides } from './leanReading';
import { paperPlots, limitsNote } from './paperPlots';
import { comparisonScale } from './comparisonProfile';
import { learningMapSvg } from './learningMap';
/* A CONVERSATION'S REPORT AS A FILE (docs/CONVERSATIONAL-DATA.md) — the same sections, poured as every Luna paper is poured
 * (lib/report/flow: blocks that measure themselves), or laid out as 16:9 slides (pptxgenjs, as the Story's deck). Simple workbook bars use native PowerPoint charts.
 * Other plots use the conversation’s drawing (lib/data/chartSvg). Each table is the result's own groups; each finding carries its kind in
 * words and the figures it rests on; a figure no result holds is printed with CHECK THIS beside it; a recommendation is printed as one.
 * The last page — or slide — says what every figure rests on: the source, the question, how many rows, worked by Luna's code.
 * Browser only (it draws pictures). */
import { comparisonTable, guideAside, guideFigure, guideSectionFigure, type GuideFigure } from './guideFigures';
import { stationSvg } from './presentationMedia';
import { chartSvg, svgToPng } from './chartSvg';
import { documentLabel, chartNow, evidenceSaid, processSteps, seriesOf, SECTION_WORD, type Chart, type ConvReport, type DataResult, type ReportSection, type Series } from './outputs';
import { INK, INK2, LINE, MUTED, WARN, BRAND } from '../reportKit';

function utcDay(at: number) {
  const d = new Date(at);
  return Number.isFinite(d.getTime()) ? d.toISOString().slice(0, 10) : '';
}

function evidenceLine(r: DataResult, report: ConvReport) {
  const day = report.form === 'presentation' && utcDay(r.at);
  return r.title + ' — ' + evidenceSaid(r) + (day ? ' · calculated ' + day : '');
}

export interface ReportInputs { report: ConvReport; results: ReadonlyMap<string, DataResult>; charts: ReadonlyMap<string, Chart>; by?: string; printed: string; /** The pictures of a report's photos; read from this device when not given (lib/data/reportPhotos). */ images?: ReadonlyMap<string, import('./reportPhotos').PhotoImage> }

const fmt = (v: number | string | null) => (v === null ? 'not recorded' : typeof v === 'number' ? (Math.abs(v) >= 1000 ? Math.round(v).toLocaleString('en-GB') : String(Math.round(v * 100) / 100)) : v);

type Picture = { dataUrl: string; width?: number; height?: number; why?: string; caption?: string; source?: string };
/** Every chart the report shows, drawn once as a picture. A study slide uses that study's own picture. */
async function pictures(i: ReportInputs, forSlides = false): Promise<Map<string, Picture>> {
  const out = new Map<string, Picture>();
  for (const s of i.report.sections) {
    if (s.kind !== 'chart') continue;
    if (s.studyId && s.picture) {
      const key = `${s.picture}:${s.studyId}`;
      if (out.has(key)) continue;
      const { studyPicture } = await import('./studyPicture');
      const pic = await studyPicture(s.studyId, s.picture);
      if ('why' in pic) { out.set(key, { dataUrl: '', why: pic.why }); continue; }
      const png = await svgToPng(pic.svg);
      out.set(key, { dataUrl: png.dataUrl, width: png.width, height: png.height, caption: pic.caption, source: pic.source });
      continue;
    }
    if (!s.chartId || out.has(s.chartId)) continue;
    const c = i.charts.get(s.chartId);
    if (!c) { out.set(s.chartId, { dataUrl: '', why: 'The chart is not in the conversation any more.' }); continue; }
    const spec = chartNow(c);
    const ser = seriesOf(spec, i.results);
    if ('why' in ser) { out.set(s.chartId, { dataUrl: '', why: ser.why }); continue; }
    if (forSlides && nativePlot(i, spec, ser)) continue;
    const png = await svgToPng(chartSvg(spec, ser, { mainLabel: i.results.get(spec.resultId)?.title, compareLabel: spec.compareLabel ?? (spec.compareResultId ? i.results.get(spec.compareResultId)?.title : undefined) }));
    out.set(s.chartId, { dataUrl: png.dataUrl, width: png.width, height: png.height });
  }
  return out;
}

/** Every plotted figure, one line each, so a second measure or a second line is not dropped from the paper. */
function plottedLines(series: Series): string[] {
  const value = (v: number | null, unit: string) => v === null ? 'not recorded' : `${v.toLocaleString('en-GB', { maximumFractionDigits: 20 })}${unit === '%' ? '%' : unit ? ` ${unit}` : ''}`;
  if (series.panels?.length) {
    return series.panels.flatMap(panel => panel.labels.map((label, i) => {
      const cols = panel.columns.map(col => `${panel.columns.length > 1 ? `${col.measure} ` : ''}${value(col.values[i], col.unit)}`).join('; ');
      return `${panel.heading ? `${panel.heading} — ` : ''}${label} — ${cols}`;
    }));
  }
  return series.labels.map((label, j) => `${label} — ${value(series.values[j], series.unit)}${series.compare ? `; comparison ${value(series.compare[j], series.unit)}` : ''}`);
}
/** A section's kind above its heading — only where it tells the reader what weight to give it: plain words and a picture need no label. */
const kindSaid = (s: ReportSection): string | undefined => (s.kind === 'text' || s.kind === 'chart' ? undefined : SECTION_WORD[s.kind].toUpperCase());
const usedResults = (i: ReportInputs): DataResult[] => [...new Set(i.report.sections.flatMap(s => s.evidence ?? []))].map(id => i.results.get(id)).filter((r): r is DataResult => !!r);

/** Share each station illustration across repeated steps in a single export. */
async function stationPictures(report: ConvReport) {
  const art = new Set(report.sections.filter(s => s.kind === 'process').flatMap(s => processSteps(s.text).map(stationSvg)));
  return new Map(await Promise.all([...art].map(async svg => [svg, (await svgToPng(svg)).dataUrl] as const)));
}

/* ------------------------------------------------------------------ the paper */
export async function reportPdf(i: ReportInputs): Promise<Blob> {
  /* a report with a look prints in the app's own faces (lib/savePdf embeds them); every other report is poured as it always was */
  const [{ jsPDF }, flow, blocks, lean, { bandPage }, kit] = await Promise.all([
    i.report.look || i.report.strategy ? import('../savePdf').then(m => m.loadPdfLib()) : import('jspdf'), import('../report/flow'), import('../report/blocks'), import('../report/lean'), import('../lean'), import('../reportKit'),
  ]);
  const { SIZE, box, heading, rows, text, wrap, font } = blocks;
  if (i.report.strategy && i.report.form==='report') {
    const {strategyPdf} = await import('./strategyFiles');
    return strategyPdf(i.report,new jsPDF({orientation:'landscape',unit:'pt',format:'a3'}));
  }
  if(assignmentKind(i.report.sections[0]?.heading??'')){
    const {assignmentPaper}=await import('./assignmentPaper');
    const paper=assignmentPaper(new jsPDF({orientation:'landscape',unit:'pt',format:'a3'}),i.report,i.printed);
    if(paper)return paper;
  }
  const [pics, stations] = await Promise.all([pictures(i), stationPictures(i.report)]);
  /* THE PHOTOS, AS PICTURES (10 December): read from this device, all at one size that keeps the paper a sensible weight */
  const images = i.images ?? (i.report.sections.some(s => s.photos?.length) ? await (await import('./reportPhotos')).reportPhotoImages(i.report, (await import('./reportPhotos')).FILE_PHOTO_BUDGET) : new Map());
  const doc = new jsPDF({ orientation: 'portrait', unit: 'pt', format: 'a4' });
  const PW = 595.28, PH = 841.89, M = 42, CW = PW - 2 * M;
  // Size the whole paper before drawing. Anything complex or too large
  // stays in the full flow below, including its evidence and figures.
  const brief=i.report;
  if(!brief.look&&!brief.cover&&!brief.delivery&&brief.sections.length>=2&&brief.sections.length<=6&&
     !guideFigure(brief)&&brief.sections.every(s=>leanReading(brief,s)&&!s.unbacked?.length&&!guideSectionFigure(brief,s))){
    const title=wrap(doc,brief.title,CW-46,24,'bold');
    const note=wrap(doc,brief.sourceNote??'',CW,10);
    const credit=wrap(doc,[i.by,i.printed].filter(Boolean).join('   /   '),CW-120,10);
    const rows=brief.sections.map(s=>{
      const head=wrap(doc,s.heading,CW-94,15,'bold');
      const lines=wrap(doc,s.text??'',CW-94,13);
      const question=s.text?.trim().endsWith('?');
      return {head,lines,question,height:head.length*19+lines.length*17+40};
    });
    const band=60+title.length*29;
    const top=M+band+note.length*13+25;
    const total=rows.reduce((n,r)=>n+r.height,0);
    const space=PH-M-42-top;
    if(credit.length<=1&&total<=space){
      const teal='#006B66';
      doc.setFillColor('#132F48');doc.rect(M,M,CW,band,'F');
      doc.setFillColor('#18B5A5');doc.rect(M,M,5,band,'F');
      font(doc,10,'bold','#AAECE4');
      doc.text(documentLabel(brief).toUpperCase(),M+22,M+26);
      doc.text('EDITION '+brief.version,PW-M-22,M+26,{align:'right'});
      font(doc,24,'bold','#FFFFFF');doc.text(title,M+22,M+59,{lineHeightFactor:29/24});
      if(note.length){font(doc,10,'normal',INK2);doc.text(note,M,M+band+19,{lineHeightFactor:1.3});}
      const extra=Math.min(28,(space-total)/rows.length);
      let y=top;
      for(const [index,r] of rows.entries()){
        const pad=extra/2;
        if(r.question){doc.setFillColor('#E2F5F2');doc.rect(M,y,CW,r.height+extra,'F');}
        else {doc.setDrawColor(LINE);doc.line(M,y,PW-M,y);}
        font(doc,14,'bold',teal);doc.text(String(index+1).padStart(2,'0'),M+14,y+pad+24);
        font(doc,15,'bold',INK);doc.text(r.head,M+58,y+pad+24,{lineHeightFactor:19/15});
        font(doc,13,'normal',INK2);doc.text(r.lines,M+58,y+pad+32+r.head.length*19,{lineHeightFactor:17/13});
        y+=r.height+extra;
      }
      doc.setDrawColor(LINE);doc.line(M,PH-M-23,PW-M,PH-M-23);
      font(doc,10,'normal',INK2);doc.text(credit,M,PH-M);
      doc.text('1 / 1',PW-M,PH-M,{align:'right'});
      kit.stampBrand(doc);
      return doc.output('blob') as Blob;
    }
  }
  const out: import('../report/flow').Block[] = [];
  /* A REPORT WITH A LOOK (lib/data/reportLook — the trusted investigation report): its cover, card heads, worked figures, actions and
     drawings, poured by the same flow as every other report. Its drawings are the app's own SVG, made pictures once here. */
  const look = i.report.look === 'investigation' ? await import('./reportLook') : undefined;
  const drawn = new Map<string, { dataUrl: string; width: number; height: number }>();
  if (look) {
    const { coverArt } = await import('./investigation/drawings');
    const art = coverArt();
    const svgs = [art, i.report.cover?.drawing?.svg, ...i.report.sections.map(s => s.drawing?.svg)].filter((x): x is string => !!x);
    for (const svg of new Set(svgs)) drawn.set(svg, await svgToPng(svg, 2, svg === art ? null : undefined));   /* the cover art lies on the navy band: no white behind it */
    if (i.report.cover) {
      const { PRODUCT } = await import('../product');
      out.push(look.coverBlock({ title: i.report.title, cover: i.report.cover, mark: PRODUCT.mark, printed: i.printed, note: i.report.sourceNote, target: i.report.sections.find(s => s.stage === 'Primary target')?.heading, art: drawn.get(art), strip: i.report.cover.drawing ? drawn.get(i.report.cover.drawing.svg) : undefined, page: { w: PW, h: PH, top: M } }));
    }
  } else out.push(lean.leanBand(bandPage(documentLabel(i.report).toUpperCase() + ' · WITH LUNA', { name: i.report.title }, undefined, undefined, [i.report.form === 'presentation' && utcDay(i.report.updated) ? ['Saved', utcDay(i.report.updated)] : ['Made', i.printed], ...(i.by ? [['By', i.by] as [string, string]] : []), ['Sections', String(i.report.sections.length)]]), i.printed));
  if (i.report.sourceNote && !look) out.push(text({text:i.report.sourceNote,size:SIZE.small,colour:MUTED,after:8}));
  const addGuideFigure = async (guide: GuideFigure) => {
    out.push(heading(guide.title, guide.kind === 'bench' ? 'ILLUSTRATED EXAMPLE' : undefined, { size: 14 }));
    if (guide.map) {
      const image=await svgToPng(learningMapSvg(guide.map));
      out.push(box(f=>f.w*image.height/image.width+8,(f,y)=>f.doc.addImage(image.dataUrl,'PNG',f.x,y,f.w,f.w*image.height/image.width,undefined,'FAST')));
      if (guide.map.review) out.push(text({text:guide.map.review,size:SIZE.small,after:8}));
      return;
    }
    const measure = guide.measure;
    if (measure) {
      const max = Math.max(0,...measure.values.map(v=>v.value));
      out.push(box(() => measure.values.length*23 + 5,(f,y)=>{
        const barWidth=f.w*.48;
        measure.values.forEach((v,index)=>{
          const line=y+index*23;
          font(f.doc,10,'normal',INK); f.doc.text(v.label,f.x,line+12);
          f.doc.setFillColor('#dce7df'); f.doc.rect(f.x+f.w*.24,line+4,barWidth,9,'F');
          if (max && v.value) { f.doc.setFillColor('#276c60'); f.doc.rect(f.x+f.w*.24,line+4,barWidth*v.value/max,9,'F'); }
          f.doc.text(v.value+' '+measure.unit,f.x+f.w*.75,line+12);
        });
      }));
      if (guide.takeaway) out.push(text({text:guide.takeaway,size:SIZE.small,after:9}));
      return;
    }
    const check = guide.inspection;
    if (check) {
      out.push(text({text:'Illustrated teaching example. ' + check.standard, size:SIZE.body, after:8}));
      out.push(box(f => f.w * check.height / check.width + 6, (f,y) => {
        f.doc.addImage(check.image,'JPEG',f.x,y,f.w,f.w * check.height / check.width);
      }));
      out.push(heading(check.status, 'DECISION', {size:12}));
      out.push(text({text:check.signal + ' ' + check.response, size:SIZE.body, after:9}));
      return;
    }
    const column = (width: number) => (width - (guide.panels.length - 1) * 10) / guide.panels.length;
    const photoHeight = (width: number) => guide.kind === 'bench' ? column(width) * 467 / 608 : 0;
    out.push(box(f => {
      const width = column(f.w) - 12;
      return photoHeight(f.w) + 26 + Math.max(...guide.panels.map(p => wrap(f.doc,p.label,width,10,'bold').length * 13 + wrap(f.doc,p.detail,width,9).length * 12));
    }, (f, y) => {
      const width = column(f.w);
      guide.panels.forEach((p, index) => {
        const x = f.x + index * (width + 10), top = y + photoHeight(f.w);
        if (p.photo) f.doc.addImage(p.photo.data, 'JPEG', x, y, width, photoHeight(f.w));
        f.doc.setFillColor(guide.kind === 'changeover' && index === 1 ? '#AD762B' : '#328476');
        f.doc.rect(x, top, width, 3, 'F');
        font(f.doc, 10, 'bold', INK);
        const label = wrap(f.doc, p.label, width - 12, 10, 'bold');
        f.doc.text(label, x + 3, top + 17);
        font(f.doc, 9, 'normal', INK2);
        f.doc.text(wrap(f.doc,p.detail,width - 12,9), x + 3, top + 19 + label.length * 13);
      });
    }));
    if (guide.takeaway) out.push(text({ text:guide.takeaway, size:SIZE.small, after:9 }));
  };
  const guide = guideFigure(i.report);
  if (guide && !look) await addGuideFigure(guide);
  else if (!look && i.report.sections.some(s => s.kind === 'finding' || s.evidence?.length || s.chartId || s.resultId)) out.push(text({ text: 'Every figure here was worked out by Luna’s code from the source named at the end. A FINDING rests on those figures; a RECOMMENDATION is a view, to be weighed; CHECK THIS marks a figure written that none of its results holds.', size: SIZE.small, colour: MUTED, after: 10 }));
  const skipped = new Set<string>();
  const isCard = (x: import('./outputs').ReportSection) => x.kind === 'finding' && !x.photos?.length && !x.ownPage && !x.drawing;
  for (const [at, s] of i.report.sections.entries()) {
    if (skipped.has(s.id)) continue;
    if (look) {
      /* two findings with no photo, side by side as cards */
      const next = i.report.sections[at + 1];
      if (isCard(s) && next && isCard(next)) { skipped.add(next.id); out.push(look.findingPair([s, next])); continue; }
      /* A POSTER: a fixed page of its own, edge to edge — when all of it fits one page; else the section is poured as below */
      if (s.poster === 'points') {
        const points = (s.text ?? '').split('\n').map(l => l.replace(/^\s*\d+[.)]\s+/, '').trim()).filter(Boolean);
        const kp = { kicker: 'What to take away', title: s.heading, sub: points.length + ' points' + (s.panels?.length ? ', and what is still open' : ''), points, panels: s.panels ?? [], mark: (await import('../product')).PRODUCT.mark };
        if (points.length && look.keyPointsPage(doc, kp, { w: PW, h: PH }, false)) { out.push(blocks.fixedPage((d, g) => { look.keyPointsPage(d, kp, g, true); })); continue; }
      }
      if (s.poster === true && s.actions?.length) {
        const [title, ...why] = (s.text ?? '').split(/\n\s*\n/).map(x => x.trim()).filter(Boolean);
        const poster = { kicker: s.stage ?? 'One-page handout', title: title ?? s.heading, why, calcs: s.calcs ?? [], strip: s.drawing ? drawn.get(s.drawing.svg) : undefined, actions: s.actions, mark: (await import('../product')).PRODUCT.mark };
        if (look.posterPage(doc, poster, { w: PW, h: PH }, false)) { out.push(blocks.fixedPage((d, g) => { look.posterPage(d, poster, g, true); })); continue; }
      }
      if (s.ownPage) out.push(blocks.pagesOf(() => undefined));
      const head = look.cardHead(s), first = out.length + 1;
      out.push(head);
      const table = s.kind === 'text' ? comparisonTable(s.text) : undefined;
      if (s.calcs?.length && s.tiles && !s.drawing) out.push(...look.calcTiles(s.calcs));
      if (table && table.headings[0] === 'Measure' && table.rows.every(r => r.every(c => c.length < 240))) {
        const scale = comparisonScale(table);
        if (scale) out.push(text({text: scale, size: SIZE.small, colour: MUTED, after: 6}));
        out.push(look.comparisonCards(table));
        if (s.meaning) out.push(look.callout('What it says', s.meaning));
      } else if (table) out.push(look.themedTable(table, s.meaning));   /* its note is the table's last row, never alone on a page */
      else if (s.text) out.push(...look.lineBlocks(s.text));
      if (s.meaning && !table) out.push(look.callout('What it means', s.meaning));
      if (s.open) out.push(look.callout('Still open', s.open, 'open'));
      if (s.panels?.length) out.push(look.panelsBlock(s.panels));
      if (s.calcs?.length && !s.tiles) out.push(...s.calcs.map(look.calcRow));
      if (s.drawing) { const png = drawn.get(s.drawing.svg); if (png) out.push(look.drawingBlock(png, s.actions?.length ? 90 : s.band ? 580 : s.ownPage ? 640 : 430)); }
      if (s.calcs?.length && s.tiles && s.drawing) out.push(...look.calcTiles(s.calcs));
      if (s.band) out.push(look.callout(s.band.label, s.band.said));
      if (s.actions?.length) out.push(...look.actionRows(s.actions, BRAND));
      const photosFrom = out.length;
      if (s.photos?.length) out.push(...look.photoGrid(s.photos.map((p, n) => ({ img: images.get(p.blobKey), said: 'Photo ' + (p.n ?? n + 1) + (p.enlarged ? ', enlarged' : '') + ' · ' + new Date(p.at).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }) + (p.caption ? ' — ' + p.caption : ''), read: p.read })), s.photos.length === 1 && !s.photoColumns ? 1 : s.photoColumns ?? 2, s.photos.length === 1 && !s.photoColumns ? 320 : 420));
      if (s.unbacked?.length) out.push(text({ text: `CHECK THIS — ${s.unbacked.join(', ')}: not in the results this rests on.`, size: SIZE.small, colour: WARN, style: 'bold', after: 7 }));
      /* a section a page could hold is kept whole: it starts overleaf rather than leave its last callout or photo alone on the next page */
      const body = out.slice(first, photosFrom);   /* its words and callouts; the photos may go on to the next page, a callout may not be left behind */
      head.keep = f => Math.min(300, body.reduce((n, x) => n + x.height(f), head.height(f)));   /* a long one may split, but starts only where its head and the first of it fit */
      continue;
    }
    out.push(heading(s.heading || SECTION_WORD[s.kind], kindSaid(s), { size: 12.5 }));
    const inset = guideSectionFigure(i.report,s);
    if (inset) await addGuideFigure(inset);
    if (inset?.map && comparisonTable(s.text)) continue;
    const comparison = s.kind === 'text' && comparisonTable(s.text);
    if (comparison) {
      const width = CW / comparison.headings.length;
      const writable = comparison.rows.every(cells=>cells.some(c=>/_{3,}/.test(c)));

      const row = (cells: string[], header: boolean) => ({
        h: (f: import('../report/flow').Frame) => Math.max(writable ? 32 : 0, 11 + Math.max(...cells.map(c => wrap(f.doc,c,width-12,9,header?'bold':'normal').length))*12),
        draw: (f: import('../report/flow').Frame, y: number) => cells.forEach((c, index) => {
          if(writable) {
            const height = Math.max(32,11+Math.max(...cells.map(c=>wrap(f.doc,c,width-12,9,header?'bold':'normal').length))*12);
            f.doc.setDrawColor(LINE); f.doc.rect(f.x+index*width,y,width,height);
            if(/^_+$/.test(c)) return;
          }
          font(f.doc,9,header?'bold':'normal',header?BRAND:INK);
          f.doc.text(wrap(f.doc,c,width-12,9,header?'bold':'normal'), f.x+index*width+3,y+11);
        }),
      });
      out.push(rows({ header:row(comparison.headings,true), rows:comparison.rows.map(r=>row(r,false)), after:'s' }));
      const plots=paperPlots(s.heading,comparison);
      for(const plot of plots) {
        const block=box(()=>202,(f,y)=>{
        const x=f.x+36, w=f.w-40;
        font(f.doc,10,'bold',BRAND); f.doc.text(plot.y,f.x,y+11);
        if(plot.control) {font(f.doc,8,'normal',MUTED);f.doc.text(limitsNote,f.x,y+23);}
        f.doc.setDrawColor(LINE);
        for(let k=0;k<=16;k++) f.doc.line(x+w*k/16,y+31,x+w*k/16,y+175);
        for(let k=0;k<=8;k++) f.doc.line(x,y+31+k*18,x+w,y+31+k*18);
        font(f.doc,9,'bold',INK); f.doc.text(plot.x,x+w/2,y+191,{align:'center'});
        });
        if(plot===plots[0]) block.keep=()=>plots.length*202;
        out.push(block);
      }
    } else if (s.kind === 'process') {
      for (const [index, step] of processSteps(s.text).entries()) {
        const image = stations.get(stationSvg(step));
        out.push(box(f => Math.max(32, wrap(f.doc, step, f.w - 52, 11).length * 14 + 12), (f, y) => {
          if (image) f.doc.addImage(image, 'PNG', f.x, y, 28, 27);
          font(f.doc, 9, 'bold', MUTED);
          f.doc.text(String(index + 1), f.x + 31, y + 16);
          font(f.doc, 11, 'normal', INK);
          f.doc.text(wrap(f.doc, step, f.w - 52, 11), f.x + 49, y + 16);
        }));
      }
    } else if (s.photos?.length) {
      for (const [n, p] of s.photos.entries()) {
        const img = images.get(p.blobKey);
        const said = `Photo ${n + 1} · ${new Date(p.at).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}${p.caption ? ' — ' + p.caption : ''}`;
        const read = p.read ? `Read from it: ${p.read}` : '';
        const fit = (w: number) => { if (!img) return { w: 0, h: 0 }; const k = Math.min(Math.min(w * 0.8, 380) / img.width, 250 / img.height); return { w: img.width * k, h: img.height * k }; };
        out.push(box(f => fit(f.w).h + 8 + wrap(f.doc, said, f.w, 9.5, 'bold').length * 12 + (read ? wrap(f.doc, read, f.w, 9).length * 11.5 : 0) + (img ? 8 : 14), (f, y) => {
          let top = y;
          if (img) {
            const size = fit(f.w);
            try { f.doc.addImage(img.dataUrl, 'JPEG', f.x, y, size.w, size.h, undefined, 'FAST'); } catch { /* the words below still print */ }
            f.doc.setDrawColor(LINE); f.doc.rect(f.x, y, size.w, size.h);
            top = y + size.h + 4;
          } else { font(f.doc, 9, 'normal', WARN); f.doc.text('The picture is not on this device.', f.x, y + 10); top = y + 14; }
          font(f.doc, 9.5, 'bold', INK); const l1 = wrap(f.doc, said, f.w, 9.5, 'bold'); f.doc.text(l1, f.x, top + 9);
          if (read) { font(f.doc, 9, 'normal', INK2); f.doc.text(wrap(f.doc, read, f.w, 9), f.x, top + 9 + l1.length * 12); }
        }));
      }
    } else if (s.text) {
      const reading=leanReading(i.report,s);
      if(reading)out.push(text({text:reading.first,size:11.5,style:'bold',colour:INK,after:reading.detail?4:9}));
      for(const para of (reading?.detail??s.text).split(/\n\s*\n/).map(x=>x.trim()).filter(Boolean))
        out.push(text({text:para,size:SIZE.body,after:7,colour:s.kind==='recommendation'?INK2:INK}));
    }
    if (s.unbacked?.length) out.push(text({ text: `CHECK THIS — ${s.unbacked.join(', ')}: not in the results this rests on.`, size: SIZE.small, colour: WARN, style: 'bold', after: 7 }));
    if (s.kind === 'recommendation') out.push(text({ text: `A recommendation — ${s.by === 'person' ? 'the person’s' : 'Luna’s'} view, not a finding.`, size: SIZE.small, colour: MUTED, after: 7 }));
    if (s.kind === 'chart' && (s.chartId || (s.studyId && s.picture))) {
      const key = s.studyId && s.picture ? `${s.picture}:${s.studyId}` : (s.chartId ?? '');
      const p = pics.get(key);
      const chart = s.chartId ? i.charts.get(s.chartId) : undefined;
      const series = chart ? seriesOf(chartNow(chart), i.results) : undefined;
      const spec = chart ? chartNow(chart) : undefined;
      const result = spec ? i.results.get(spec.resultId) : undefined;
      const finding = series && !('why' in series) ? series.finding : p?.caption;
      if (finding) out.push(text({ text: finding, size: SIZE.body, style: 'bold', after: 8 }));
      if (p?.dataUrl) {
        const fit = (width: number) => { const ratio = (p.height ?? 400) / (p.width ?? 720); const h = Math.min(350, width * ratio); return { w: h / ratio, h }; };
        out.push(box(f => fit(f.w).h + 8, (f, y) => { const image = fit(f.w); const x = f.x + (f.w - image.w) / 2; try { f.doc.addImage(p.dataUrl, 'PNG', x, y, image.w, image.h); } catch { /* the values below still print */ } f.doc.setDrawColor(LINE); f.doc.rect(x, y, image.w, image.h); }));
      } else out.push(text({ text: p?.why ?? 'The chart could not be drawn.', size: SIZE.small, colour: WARN, after: 7 }));
      const sourceName = result?.source.name ?? p?.source;
      if (sourceName) out.push(text({ text: `Source · ${sourceName}${result?.source.sheet ? ` › ${result.source.sheet}` : ''}`, size: SIZE.small, colour: MUTED, after: 6 }));
      if (series && !('why' in series)) {
        for (const n of series.notes) out.push(text({ text: n, size: SIZE.small, colour: MUTED, after: 3 }));
        const lines = plottedLines(series);
        if (lines.length) {
          out.push(heading('All plotted values', 'CHART DATA', { size: 10 }));
          for (const line of lines) out.push(text({ text: line, size: SIZE.small, colour: INK2, after: 2 }));
        }
      }
    }
    if (s.kind === 'table' && s.resultId) {
      const r = i.results.get(s.resultId);
      if (r) {
        const cols = [...(r.result.groupBy.length ? r.result.groupBy : ['']), ...r.result.measures];
        const lines = r.result.groups.slice(0, 40).map(g => [...(g.key.length ? g.key : ['All']), ...g.values.map(fmt)]);
        const wcol = CW / cols.length;
        const row = (cells: string[], bold: boolean) => ({
          h: () => 16,
          draw: (f: import('../report/flow').Frame, y: number) => {
            cells.forEach((c, k) => { font(f.doc, 8.5, bold ? 'bold' : 'normal', bold ? INK : INK2); f.doc.text(wrap(f.doc, c, wcol - 6, 8.5)[0] ?? '', f.x + k * wcol, y + 11); });
            f.doc.setDrawColor(LINE); f.doc.line(f.x, y + 15, f.x + f.w, y + 15);
          },
        });
        out.push(rows({ header: row(cols, true), rows: lines.map(l => row(l.map(String), false)), after: 's' }));
        out.push(text({ text: `Totals: ${r.result.totals.map(fmt).join(', ')}${r.result.groups.length > 40 ? ` · the first 40 of ${r.result.groups.length} groups` : ''}.`, size: SIZE.small, colour: MUTED, after: 7 }));
      }
    }
  }
  const used = usedResults(i);
  if (used.length) {
    out.push(heading('What the figures rest on', 'SOURCES AND METHOD', { size: 12.5 }));
    for (const r of used) {
      out.push(text({ text: evidenceLine(r, i.report), size: SIZE.small, colour: INK2, after: 4 }));
      for (const n of r.result.notes) out.push(text({ text: `· ${n}`, size: SIZE.small, colour: MUTED, after: 2 }));
    }
  }
  const base = { doc, x: M, w: CW, top: M, bottom: PH - M - 20 };
  const density = await flow.chooseDensity(base, () => out);
  await flow.pour({ ...base, density, dry: false }, out, () => doc.addPage('a4', 'portrait'));
  const pages = doc.getNumberOfPages();
  if (look && i.report.cover) kit.brandedAlready(doc, 1);
  for (let p = look && i.report.cover ? 2 : 1; p <= pages; p++) { doc.setPage(p); font(doc, 7.5, 'normal', MUTED); doc.text(`${i.report.title}${i.report.form === 'presentation' ? ' · v' + i.report.version : ''} — made with Luna · printed ${i.printed} · page ${p} of ${pages}`, M, PH - 18); }
  kit.stampBrand(doc);
  return doc.output('blob') as Blob;
}

/* ------------------------------------------------------------------ the slides */
const HEX = (c: string) => c.replace('#', '').toUpperCase();
function nativePlot(i: ReportInputs, spec: ReturnType<typeof chartNow>, series: Series) {
  if (i.report.form !== 'presentation' || i.report.delivery || i.results.get(spec.resultId)?.source.kind !== 'workbook') return;
  if (plottedLines(series).some(line => line.length > 27)) return;
  return editableBars(spec, series);
}

export async function reportDeck(i: ReportInputs): Promise<Blob> {
  if (i.report.strategy && i.report.form==='report') {
    const {strategySlides} = await import('./strategyFiles');
    return strategySlides(i.report);
  }
  const { default: PptxGenJS } = await import('pptxgenjs');
  const [pics, stations] = await Promise.all([pictures(i, true), stationPictures(i.report)]);
  const pptx = new PptxGenJS();
  pptx.layout = 'LAYOUT_16x9';
  pptx.title = i.report.title;
  pptx.revision = String(i.report.version);
  const W = 10, H = 5.625, M = 0.5;
  let n = 0;
  const slide = (title?: string, tag?: string) => {
    const sl = pptx.addSlide(); n++;
    sl.background = { color: 'FFFFFF' };
    if (title) {
      if (tag) sl.addText(tag, { x: M, y: 0.22, w: 6, h: 0.3, fontFace: 'Calibri', fontSize: 10, bold: true, color: HEX(BRAND), charSpacing: 2 });
      sl.addText(title, { x: M, y: 0.48, w: W - 2 * M, h: 0.5, fontFace: 'Calibri', fontSize: 22, bold: true, color: HEX(INK), fit: 'shrink' });
      sl.addShape(pptx.ShapeType.line, { x: M, y: 1.02, w: W - 2 * M, h: 0, line: { color: HEX(LINE), width: 0.75 } });
    }
    sl.addText(`${i.report.title} · ${n}`, { x: W - M - 5, y: H - 0.38, w: 5, h: 0.3, fontFace: 'Calibri', fontSize: 9, color: HEX(MUTED), align: 'right' });
    sl.addText('Made with Luna', { x: M, y: H - 0.38, w: 4, h: 0.3, fontFace: 'Calibri', fontSize: 9, color: HEX(MUTED) });
    return sl;
  };
  { const sl = slide(); sl.addShape(pptx.ShapeType.rect, { x: 0, y: 0, w: W, h: 0.18, fill: { color: HEX(BRAND) } }); sl.addText(i.report.title, { x: M, y: 1.6, w: W - 2 * M, h: 1.2, fontFace: 'Calibri', fontSize: 34, bold: true, color: HEX(INK), fit: 'shrink' }); sl.addText(['Version ' + i.report.version, i.report.form === 'presentation' && utcDay(i.report.updated) ? 'Saved ' + utcDay(i.report.updated) : i.printed, i.by, i.report.sourceNote].filter(Boolean).join(' · '), { x: M, y: 2.95, w: W - 2 * M, h: 1.2, fit: 'shrink', fontFace: 'Calibri', fontSize: 14, color: HEX(INK2) }); }
  const addGuideFigure = async (guide: GuideFigure) => {
    const visual = slide(guide.title, guide.kind === 'bench' ? 'ILLUSTRATED EXAMPLE' : undefined);
    if (guide.map) {
      const image=await svgToPng(learningMapSvg(guide.map,'landscape'));
      const height=Math.min(3.72,(W-2*M)*image.height/image.width), width=height*image.width/image.height;
      visual.addImage({data:image.dataUrl,altText:guide.map.routes.map(r=>[r.observation,r.change,r.check].join(' → ')).join('. '),x:(W-width)/2,y:1.05,w:width,h:height});
      const reviewTop=1.05+height+0.08;
      if (guide.map.review && reviewTop < 4.85) visual.addText(guide.map.review,{x:M,y:reviewTop,w:W-2*M,h:.52,fontSize:12,color:HEX(INK)});
      return;
    }
    const measure = guide.measure;
    if (measure) {
      const max = Math.max(0,...measure.values.map(v=>v.value));
      measure.values.forEach((v,index)=>{
        const y=1.5+index*.65;
        visual.addText(v.label,{x:M,y,w:2,h:.4,fontSize:17,color:HEX(INK)});
        visual.addShape(pptx.ShapeType.rect,{x:M+2.1,y:y+.05,w:W*.4,h:.22,line:{type:'none'},fill:{color:'DCE7DF'}});
        if (max && v.value) visual.addShape(pptx.ShapeType.rect,{x:M+2.1,y:y+.05,w:W*.4*v.value/max,h:.22,line:{type:'none'},fill:{color:'276C60'}});
        visual.addText(v.value+' '+measure.unit,{x:M+2.3+W*.4,y,w:2.2,h:.4,fontSize:16,color:HEX(INK)});
      });
      if (guide.takeaway) visual.addText(guide.takeaway,{x:M,y:4.1,w:W-2*M,h:.5,fontSize:13,color:HEX(MUTED)});
      return;
    }
    const check = guide.inspection;
    if (check) {
      const w = (W - 2*M)*.61, h = w * check.height/check.width, x = M + w + .22;
      visual.addImage({data:check.image,altText:check.alt,x:M,y:1.45,w,h});
      visual.addText('Illustrated example · ' + check.standard,{x:M,y:1,w:W-2*M,h:.42,fontSize:14,color:HEX(INK2)});
      visual.addText(check.status,{x,y:1.6,w:W-M-x,h:.5,bold:true,fontSize:21,color:HEX(INK)});
      visual.addText(check.signal + '\n\n' + check.response,{x,y:2.15,w:W-M-x,h:2.6,fontSize:14,fit:'shrink',valign:'top',color:HEX(INK2)});
      return;
    }
    const width = (W - 2*M - (guide.panels.length-1)*.15) / guide.panels.length;
    guide.panels.forEach((p,index) => {
      const x = M + index*(width+.15);
      const height = p.photo ? 2.45 : 0;
      if (p.photo) {
        const imageWidth = height*608/467;
        visual.addImage({data:p.photo.data, altText:p.photo.alt, x:x+(width-imageWidth)/2, y:1.12, w:imageWidth, h:height});
      }
      const y = 1.17 + height;
      visual.addShape(pptx.ShapeType.rect,{x,y,w:width,h:.05,line:{type:'none'},fill:{color:guide.kind==='changeover'&&index===1?'AD762B':'328476'}});
      visual.addText(p.label,{x,y:y+.08,w:width,h:.45,bold:true,fontSize:16,fit:'shrink',color:HEX(INK)});
      visual.addText(p.detail,{x,y:y+.54,w:width,h:p.photo ? .62 : 2.3,fontSize:p.photo?12:15,fit:'shrink',valign:'top',color:HEX(INK2)});
    });
    if (guide.takeaway) visual.addText(guide.takeaway,{x:M,y:4.85,w:W-2*M,h:.32,fontSize:10,fit:'shrink',color:HEX(MUTED)});
  }
  const lead = guideFigure(i.report);
  if (lead) await addGuideFigure(lead);
  for (const s of i.report.sections) {
    const inset = guideSectionFigure(i.report,s);
    if (inset) await addGuideFigure(inset);
    if (inset?.map && comparisonTable(s.text)) continue;
    const comparison = s.kind === 'text' && comparisonTable(s.text);
    const reading=leanReading(i.report,s);
    if(reading&&!comparison) {
      const pages=readingSlides(reading);
      const tag=guideAside(s.heading)?'READING':i.report.purpose==='training'?'LESSON':documentLabel(i.report).toUpperCase();
      pages.forEach((lines,j)=>{
        const card=slide(s.heading||i.report.title,tag+(pages.length>1?'   '+(j+1)+' / '+pages.length:''));
        card.addShape(pptx.ShapeType.rect,{x:M,y:1.34,w:.065,h:3.02,fill:{color:HEX(BRAND)},line:{type:'none'}});
        let top=1.34;
        lines.forEach((line,k)=>{
          const h=.15+Math.ceil(line.length/(k?66:52))*(k?.32:.42);
          card.addText(line,{x:M+.26,y:top,w:W-2*M-.32,h,fontFace:'Calibri',fontSize:k?17:22,bold:!k,color:HEX(k?INK2:INK),valign:'top',fit:'shrink',margin:0});
          top+=h+.12;
        });
        if(s.unbacked?.length)card.addText('Check this: '+s.unbacked.join(', '),{x:M,y:4.65,w:W-2*M,h:.4,fontSize:12,color:HEX(WARN),fit:'shrink'});
      });
      continue;
    }
    const sl = slide(s.heading || SECTION_WORD[s.kind], kindSaid(s));
    let y = 1.2;
    if (comparison) {
      sl.addTable([comparison.headings.map(cell => ({text:cell,options:{bold:true,color:HEX(BRAND)}})), ...comparison.rows.map(row => row.map(text => ({text})))],
        {x:M,y,w:W-2*M,fontSize:13,fontFace:'Calibri',color:HEX(INK),border:{type:'solid',pt:.5,color:HEX(LINE)},autoPage:true,autoPageRepeatHeader:true,autoPageSlideStartY:1.2});
      continue;
    }
    if (s.kind === 'process') {
      const steps = processSteps(s.text);
      let card = sl;
      for (const [index, step] of steps.entries()) {
        if (index > 0 && index % 4 === 0) card = slide(s.heading, 'PROCESS · CONTINUED');
        const row = index % 4;
        const image = stations.get(stationSvg(step));
        if (image) card.addImage({ data: image, x: M, y: 1.22 + row * .82, w: .68, h: .65 });
        card.addText(`${index + 1}.  ${step}`, { x: M + .9, y: 1.22 + row * .82, w: W - 2 * M - .9, h: .65, fontFace: 'Calibri', fontSize: 19, fit: 'shrink', color: HEX(INK) });
      }
      if (s.unbacked?.length) card.addText(`Check this: ${s.unbacked.join(', ')}`, { x: M, y: 4.63, w: W - 2 * M, h: .4, fontSize: 11, color: HEX(WARN) });
      continue;
    }
    if (s.kind === 'chart' && (s.chartId || (s.studyId && s.picture))) {
      const key = s.studyId && s.picture ? `${s.picture}:${s.studyId}` : (s.chartId ?? '');
      const p = pics.get(key);
      const chart = s.chartId ? i.charts.get(s.chartId) : undefined;
      const series = chart ? seriesOf(chartNow(chart), i.results) : undefined;
      const spec = chart ? chartNow(chart) : undefined;
      const result = spec ? i.results.get(spec.resultId) : undefined;
      const finding = series && !('why' in series) ? series.finding : p?.caption;
      if (finding) sl.addText(finding, { x: M, y: 1.12, w: W - 2 * M, h: 0.72, fontFace: 'Calibri', fontSize: 18, bold: true, color: HEX(INK), fit: 'shrink' });
      y = finding ? 1.9 : 1.15;
      const plot = spec && series && !('why' in series) && nativePlot(i, spec, series);
      if (plot && spec && series && !('why' in series)) {
        const caption = [spec.title, series.unit].filter(Boolean).join(' · ');
        sl.addText(caption, {x:M, y, w:5.8, h:0.32, margin:0, fontSize:13, bold:true, color:HEX(INK2), fit:'shrink'});
        sl.addChart(pptx.ChartType.bar, [plot.data], {
          x:M, y:y+0.36, w:5.8, h:4.78-y-0.36, barDir:plot.direction, barGapWidthPct:72,
          chartColors:['117D79'], showLegend:false, showValue:true, dataLabelFontSize:12,
          dataLabelFormatCode:plot.format, dataLabelColor:HEX(INK), dataLabelPosition:'outEnd',
          catAxisLabelFontSize:12, catAxisLabelColor:HEX(INK), valAxisHidden:true,
          valAxisMinVal:0, valGridLine:{style:'none'}, catGridLine:{style:'none'},
        });
        const rows = plottedLines(series).map(line => [{text:line}]);
        sl.addTable([[{text:'Saved figures · v' + i.report.version,
          options:{bold:true, fill:{color:'E6F6F4'}}}], ...rows], {
          x:6.55, y:y+0.28, w:2.95, rowH:0.43, fontSize:12, color:HEX(INK),
          border:{type:'solid',pt:0.5,color:HEX(LINE)}, autoPage:false,
        });
      } else if (p?.dataUrl) {
        const ratio = (p.height ?? 400) / (p.width ?? 720);
        const maxH = 4.82 - y;
        const h = Math.min(maxH, (W - 2 * M) * ratio);
        const w = Math.min(W - 2 * M, h / ratio);
        sl.addImage({ data: p.dataUrl, x: (W - w) / 2, y, w, h });
      } else sl.addText(p?.why ?? 'The chart could not be drawn.', { x: M, y, w: W - 2 * M, h: 0.4, fontFace: 'Calibri', fontSize: 12, color: HEX(WARN) });
      const sourceName = result?.source.name ?? p?.source;
      const source = sourceName ? `Source · ${sourceName}${result?.source.sheet ? ` › ${result.source.sheet}` : ''}` : '';
      if (source) sl.addText(source, { x: M, y: 4.86, w: W - 2 * M, h: 0.28, fontFace: 'Calibri', fontSize: 12, color: HEX(MUTED) });
      if (plot || !series || 'why' in series) continue;
      const lines = plottedLines(series);
      for (let start = 0; start < lines.length; start += 10) {
        const page = slide(`${s.heading || 'Chart'} — values ${start + 1}–${Math.min(start + 10, lines.length)}`, 'CHART DATA');
        const rows = lines.slice(start, start + 10).map(line => [line]);
        page.addTable([[{ text: 'Plotted value' }], ...rows.map(row => row.map(cell => ({ text: cell })))], { x: M, y: 1.2, w: W - 2 * M, fontFace: 'Calibri', fontSize: 12, color: HEX(INK2), border: { type: 'solid', pt: 0.5, color: HEX(LINE) }, autoPage: false });
      }
      continue;
    }
    if (s.kind === 'table' && s.resultId) {
      const r = i.results.get(s.resultId);
      if (r) {
        const head = [...(r.result.groupBy.length ? r.result.groupBy : ['']), ...r.result.measures].map(t => ({ text: t, options: { bold: true, color: HEX(INK) } }));
        const body = r.result.groups.slice(0, 12).map(g => [...(g.key.length ? g.key : ['All']), ...g.values.map(fmt)].map(t => ({ text: String(t) })));
        sl.addTable([head, ...body], { x: M, y, w: W - 2 * M, fontFace: 'Calibri', fontSize: 11, color: HEX(INK2), border: { type: 'solid', pt: 0.5, color: HEX(LINE) }, autoPage: false });
      }
      continue;
    }
    const tail = [s.unbacked?.length ? `CHECK THIS — ${s.unbacked.join(', ')}: not in the results this rests on.` : '', s.kind === 'recommendation' ? `A recommendation — ${s.by === 'person' ? 'the person’s' : 'Luna’s'} view, not a finding.` : ''].filter(Boolean).join('  ');
    sl.addText(s.text ?? '', { x: M, y, w: W - 2 * M, h: 3.4, fontFace: 'Calibri', fontSize: 16, color: HEX(INK), valign: 'top', fit: 'shrink' });
    if (tail) sl.addText(tail, { x: M, y: 4.65, w: W - 2 * M, h: 0.4, fontFace: 'Calibri', fontSize: 10, color: HEX(s.unbacked?.length ? WARN : MUTED), fit: 'shrink' });
  }
  const used = usedResults(i);
  if (used.length) {
    const sl = slide('What the figures rest on', 'SOURCES AND METHOD');
    sl.addText(used.map(r => evidenceLine(r, i.report)).join('\n\n'), { x: M, y: 1.2, w: W - 2 * M, h: 3.6, fontFace: 'Calibri', fontSize: 11, color: HEX(INK2), valign: 'top', fit: 'shrink' });
  }
  return await pptx.write({ outputType: 'blob' }) as Blob;
}
