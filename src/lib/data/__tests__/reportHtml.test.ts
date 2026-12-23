import { describe, expect, it } from 'vitest';
import { runQuery, type Measure } from '../../workbook/query';
import { readTiny } from '../../workbook/__tests__/tinyBook';
import { dashboardGap, dashboardFinding, dashboardCoverageKeys } from '../dashboardAnalysis';
import { dashboardStatuses } from '../dashboardTargets';
import { reportHtml } from '../reportHtml';
import type { Chart, ConvReport, DataResult } from '../outputs';

const result: DataResult = {
  id: 'R1', title: 'Stops <script>alert(1)</script>', at: 1,
  source: { kind: 'workbook', id: 'W1', name: 'Production log' },
  query: { groupBy: ['Line'], measures: [{ op: 'sum', column: 'Minutes' }] },
  result: { sheet: 'Stops', rowsScanned: 4, rowsMatched: 4, groupBy: ['Line'], measures: ['sum of Minutes'], groups: [
    { key: ['Line A'], values: [5], rows: 1, refs: ['Stops!A2'] },
    { key: ['Line B'], values: [9], rows: 2, refs: ['Stops!A3'] },
    { key: ['Line C'], values: [3], rows: 1, refs: ['Stops!A4'] },
  ], groupsTotal: 4, totals: [20], skipped: [], notes: [] },
};
const chart: Chart = { id: 'C1', at: 1, versions: [{ resultId: 'R1', type: 'column', measure: 0, title: 'Stops by line' }] };
const report: ConvReport = {
  id: 'D1', title: 'Shift <script>alert(1)</script>', form: 'presentation', at: 1, updated: 1, version: 1,
  sections: [
    { id: 'S1', kind: 'finding', heading: 'Result', text: 'Line B lost 9 minutes.\n\nKeep <script>bad()</script> literal.', evidence: ['R1'], unbacked: ['99'] },
    { id: 'S2', kind: 'chart', heading: 'Trend', chartId: 'C1' },
    { id: 'S3', kind: 'table', heading: 'All lines', resultId: 'R1' },
    { id: 'S4', kind: 'recommendation', heading: 'Next', text: 'Check the bagger.', by: 'luna' },
  ],
};

describe('Luna standalone HTML', () => {
  it('marks incomplete measures and dependent ratios before drill-through, preserving valid zeros',async()=>{
    const mixed:DataResult = {...result,result:{...result.result,groupsTotal:3,
      measures:['sum of Minutes','sum of Hours','Rate','Adjusted'], totals:[20,40,0.5,10],
      derived:[{as:'Rate',op:'ratio',a:'sum of Minutes',b:'sum of Hours'},
        {as:'Adjusted',op:'product',a:'Rate',b:'sum of Hours'}],
      skipped:[{measure:'sum of Minutes',count:1,refs:['Stops!A5']}]}};
    const html=await reportHtml({report,dashboard:true,printed:'Today',results:new Map([[mixed.id,mixed]]),charts:new Map()}).text();
    expect(html).toMatch(/<strong>20<.strong>.*?data-coverage-warning>Partial · 1 of 4 excluded<.small>.*?<.summary>/);
    expect(dashboardGap(mixed,1)).toBeUndefined();
    expect(dashboardFinding(mixed,0)).toBeUndefined();
    const targets = dashboardStatuses([mixed],{'R1/3':{direction:'at-most',value:15},'R1/1':{direction:'at-most',value:45}});
    expect(targets.get('R1/3')?.tone).toBe('neutral');
    expect(targets.get('R1/1')?.tone).toBe('good');
    mixed.result.skipped.push({measure:'sum of Hours',count:2,refs:[]});
    expect(dashboardGap(mixed,3)).toBe('Partial · Minutes · 1 of 4 excluded / Hours · 2 of 4 excluded');
    mixed.result.skipped=[];
    mixed.result.totals[0]=0;
    expect(dashboardGap(mixed,0)).toBeUndefined();
  });

  it('keeps supporting counts in Full analysis and promotes counts with their own target or count-only brief', async () => {
    const mixed: DataResult = { ...result,
      query: {measures:[{op:'count'},{op:'sum',column:'Planned units'},{op:'count',column:'Planned units'}]},
      result:{...result.result,sheet:'Order releases',measures:['rows','sum of Planned units','count of Planned units'],totals:[4,165,4],groups:[],groupsTotal:0},
    };
    const render = async (r:DataResult, targets?:import('../dashboardTargets').DashboardTargets) =>
      (await reportHtml({report,dashboard:true,targets,printed:'Today',results:new Map([[r.id,r]]),charts:new Map()}).text());
    const card = (html:string,index:number) => html.match(new RegExp('<details class="metric-drill"[^>]*data-measure="'+index+'"[^>]*>'))?.[0];
    const html=await render(mixed);
    expect(html).toContain('id="view-analysis"');
    expect(card(html,0)).toContain('data-secondary');
    expect(card(html,1)).not.toContain('data-secondary');
    expect(card(html,2)).toContain('data-secondary');
    expect(card(await render(mixed,{'R1/0':{direction:'at-least',value:5}}),0)).not.toContain('data-secondary');
    const countOnly={...mixed,query:{measures:[{op:'count'}]},result:{...mixed.result,measures:['rows'],totals:[4]}};
    expect(card(await render(countOnly),0)).not.toContain('data-secondary');
  });

  it('keeps job identifiers with stop coverage unless the job count has its own brief or target', async () => {
    const {store,p}=await readTiny({
      Stops: [['Cell','Job','Minutes'],['Orion','A',18],['Orion','A',12],['Lyra','X',900],
        ['Orion','B',0],['Orion','C',10],['Orion','C',25],['Orion','D',null],['Lyra','Y',100]],
      Claims: [['Claim ID','Status'],['Q1','Initial'],['Q1','Review'],['Q8','Initial'],['Q9','Initial']],
    },'MillReview.xlsx');
    const brief: ConvReport={...report,sections:[
      {id:'A',kind:'table',heading:'Orion',resultId:'S'},
      {id:'B',kind:'table',heading:'Site claims',resultId:'C'},
    ]};
    const jobs: Measure={op:'distinct',column:'Job'};
    const run=async (id:string,sheet:string,measures:Measure[]):Promise<DataResult>=>{
      const filters=sheet==='Stops'?[{column:'Cell',op:'eq' as const,value:'Orion'}]:[];
      const query={sheet,filters,measures};
      return {id,title:sheet,at:1,source:{...result.source,sheet},query,result:await runQuery(store,p,query)};
    };
    const claims=await run('C','Claims',[{op:'distinct',column:'Claim ID'}]);
    const stops=await run('S','Stops',[{op:'sum',column:'Minutes'},{op:'count',column:'Minutes'},jobs]);
    expect(stops.result.totals).toEqual([65,5,4]);
    expect(claims.result.totals).toEqual([3]);
    const headlines=async (r:DataResult,targets?:import('../dashboardTargets').DashboardTargets)=>{
      const html=await reportHtml({report:brief,dashboard:true,targets,printed:'Today',charts:new Map(),
        results:new Map([['S',r],['C',claims]])}).text();
      return [...html.matchAll(/<details class="metric-drill"([^>]*)><summary>.*?<strong>(.*?)<\/strong>/g)]
        .filter(m=>!m[1].includes('data-secondary')).map(m=>m[2]).sort();
    };
    expect(await headlines(stops)).toEqual(['3','65']);
    expect(await headlines(stops,{'S/2':{direction:'at-least',value:5}})).toEqual(['3','4','65']);
    expect(await headlines(await run('S','Stops',[jobs]))).toEqual(['3','4']);
    const coverage=(column:string)=>dashboardCoverageKeys([{...stops,query:{measures:[
      {op:'sum',column:'Minutes'},{op:'distinct',column},
    ]}}]);
    expect(coverage('Job number').has('S/1')).toBe(true);
    expect(coverage('Job type').has('S/1')).toBe(false);
    for(const column of ['Lot','Batch code','Batch No','Lot number','Load','Kiln load number','Load code']){
      expect(coverage(column).has('S/1')).toBe(true);
    }
    for(const column of ['Lot type','Batch size','Lot status','Load type','Load factor','Load size'])expect(coverage(column).has('S/1')).toBe(false);
  });

  it('shows a kiln load count beside energy only when targeted or asked for separately', async () => {
    const {store,p}=await readTiny({
      Heat:[['Load','Power kWh'],['A',7.25],['A',6.75],['B',-4],['B',null],['C',0],['C',2.5]],
    },'Kilns.xlsx');
    const loads:Measure={op:'distinct',column:'Load'};
    const headlines=async(measures:Measure[],targets?:import('../dashboardTargets').DashboardTargets)=>{
      const query={sheet:'Heat',measures};
      const r:DataResult={...result,query,result:await runQuery(store,p,query)};
      const html=await reportHtml({report,dashboard:true,targets,printed:'Today',charts:new Map(),results:new Map([[r.id,r]])}).text();
      const cards=[...html.matchAll(/<details class="metric-drill"([^>]*)><summary>.*?<strong>(.*?)<\/strong>/g)];
      expect(cards).toHaveLength(measures.length);
      return cards.filter(m=>!m[1].includes('data-secondary')).map(m=>m[2]).sort();
    };
    const mixed:Measure[]=[{op:'sum',column:'Power kWh'},{op:'count',column:'Power kWh'},loads];
    expect(await headlines(mixed)).toEqual(['12.5']);
    expect(await headlines(mixed,{'R1/2':{direction:'at-least',value:5}})).toEqual(['12.5','3']);
    expect(await headlines([loads])).toEqual(['3']);
  });

  it('keeps distinct lots with mixed rinse volumes in detail and promotes count-only holds', async () => {
    const {store,p}=await readTiny({
      Rinse:[['Lot','Delta litres'],['A',21],['A',7],['C',-5],['C',0],['B',null]],
      Holds:[['Lot','Stage'],['A','New'],['A','Closed'],['B','New']],
    },'Finish.xlsx');
    const lots:Measure={op:'distinct',column:'Lot'};
    const load=async (id:string,sheet:string,measures:Measure[]):Promise<DataResult>=>{
      const query={sheet,measures};
      return {id,title:sheet,at:1,source:{...result.source,sheet},query,result:await runQuery(store,p,query)};
    };
    const rinse=await load('R','Rinse',[{op:'sum',column:'Delta litres'},lots]);
    const holds=await load('H','Holds',[lots]);
    expect(rinse.result.totals).toEqual([23,3]);
    expect(holds.result.totals).toEqual([2]);
    expect([...dashboardCoverageKeys([rinse,holds])]).toEqual(['R/1']);
  });

  it('retains the two-column headings for distinct batch codes and preserves a mixed form', async () => {
    const {p} = await readTiny({
      Runs: [['Batch code','Minutes'],['P1',12],['P2',10],['P3',0],['P4',4]],
      Signoff: [['Operator ID','Pat'],['Area','South'],['Checked',12],['Rejected',1],['Action','Recheck']],
    });
    expect(p.sheets[0].columns.map(c=>c.name)).toEqual(['Batch code','Minutes']);
    expect(p.sheets[0].rows).toBe(4);
    expect(p.sheets[1].form).toBe(true);
  });

  it('keeps distinct quality tickets on the overview when corrected giveaway tickets are supporting counts', async () => {
    const board: ConvReport = {...report, title:'Packing review', sections:[
      {id:'A', kind:'table', heading:'Giveaway', resultId:'G'},
      {id:'B', kind:'table', heading:'Quality', resultId:'Q'},
    ]};
    const tickets: Measure = {op:'distinct', column:'Ticket ID'};
    async function render(corrected: boolean) {
      const {store, p} = await readTiny({
        Giveaway: [
          ['Ticket ID', 'Grams'], ['A', 12], ['A', 6], ['B', 0], ['C', corrected ? 9 : null],
        ],
        Quality: [
          ['Ticket ID', 'Inspection'], ['A', 'Initial'], ['A', 'Repeat'], ['D', 'Initial'],
        ],
      }, 'Packing.xlsx');
      async function ask(id: string, sheet: string, measures: Measure[]): Promise<DataResult> {
        const query = {sheet, measures};
        return {id, title:sheet, at:1, query, result:await runQuery(store, p, query),
          source:{kind:'workbook', id:corrected ? 'revision' : 'original', name:p.name}};
      }
      // Four quantity measures could fill the overview on their own.
      const grams = await ask('G', 'Giveaway', [tickets, {op:'count',column:'Grams'},
        {op:'sum',column:'Grams'}, {op:'avg',column:'Grams'}, {op:'max',column:'Grams'}, {op:'min',column:'Grams'}]);
      const quality = await ask('Q', 'Quality', [tickets]);
      const html = await reportHtml({report:board, dashboard:true, printed:'Today', charts:new Map(),
        results:new Map([['G', grams], ['Q', quality]])}).text();
      const card = (id:string, index:number) => html.match(new RegExp(
        '<details class="metric-drill"[^>]*data-result="'+id+'" data-measure="'+index+'"><summary>.*?</summary>'))?.[0];
      // Three giveaway tickets support a weight total. Two quality tickets are the KPI despite three inspections.
      expect(card('G',0)).toContain('data-secondary');
      expect(card('G',0)).toContain('<strong>3</strong>');
      expect(card('G',1)).toContain('data-secondary');
      expect(card('G',2)).not.toContain('data-secondary');
      expect(card('Q',0)).toContain('<strong>2</strong>');
      expect(card('Q',0)).not.toContain('data-secondary');
      return {sum:card('G',2), recorded:card('G',1)};
    }

    const before = await render(false);
    expect(before.recorded).toContain('<strong>3</strong>');
    expect(before.sum).toContain('<strong>18</strong>');
    expect(before.sum).toContain('Partial · 1 of 4 excluded');
    const after = await render(true);
    expect(after.recorded).toContain('<strong>4</strong>');
    expect(after.sum).toContain('<strong>27</strong>');
    expect(after.sum).not.toContain('data-coverage-warning');
  });

  it('keeps negative values visible when refreshed data no longer fits a pie chart', async () => {
    const signed = {...result,result:{...result.result,groups:result.result.groups.map((g,i)=>i ? g : {...g,values:[-5]})}};
    const pie = {...chart,versions:[{...chart.versions[0],type:'pie' as const}]};
    const html = await reportHtml({report,dashboard:true,printed:'Today',results:new Map([[signed.id,signed]]),charts:new Map([[pie.id,pie]])}).text();
    expect(html).toContain('cannot form pie slices');
    expect(html).toContain('<td>-5</td>');
    expect(html).not.toContain('data-chart-point=');
  });
  it('includes animated slides, plotted values, source evidence and honesty marks without running source text as markup', async () => {
    const blob = reportHtml({ report, results: new Map([['R1', result]]), charts: new Map([['C1', chart]]), printed: '25 November 2026' });
    const html = await blob.text();
    expect(blob.type).toBe('text/html;charset=utf-8');
    expect(html).toContain('<body class="presentation">');
    expect(html).toContain('prefers-reduced-motion');
    expect(html).toContain('All plotted values (3)');
    expect(html).toContain('class="values" open');
    expect(html).toContain('.chart{margin:18px 0;overflow-x:auto}');
    expect(html).toContain('Line C');
    expect(html).toContain('Showing 3 of 4 groups');
    expect(html).toContain('Totals across all matched rows: 20');
    expect(html).toContain('What the figures rest on');
    expect(html).toContain('Check this: 99');
    expect(html).toContain('Luna’s view, not a finding');
    expect(html).not.toContain('<script>');
    expect(html).toContain('&lt;script&gt;bad()&lt;/script&gt;');
  });

  it('names the dashboard slice and an empty range without adding a script', async () => {
    const blob = reportHtml({
      dashboard: true, report, results: new Map([['R1', result]]), charts: new Map([['C1', chart]]), printed: '6 December 2026',
      slice: { caption: 'Showing 1 Jan 2026 – 7 Jan 2026. Hidden: Scrap <script>.', empty: true },
    });
    const html = await blob.text();
    expect(html).toContain('<body class="dashboard">');
    expect(html).toContain("script-src 'none'");
    expect(html).toContain('Showing 1 Jan 2026 – 7 Jan 2026. Hidden: Scrap &lt;script&gt;.');
    expect(html).toContain('No data in this range.');
    expect(html).not.toContain('<script>');
    const full = await reportHtml({ dashboard: true, report, results: new Map([['R1', result]]), charts: new Map([['C1', chart]]), printed: '6 December 2026' }).text();
    expect(full).not.toContain('No data in this range.');
  });
});

import {editableProcess,leanReading,readingSlides} from '../leanReading';
import {reportDocx} from '../reportDocx';
import {unzipSync,strFromU8} from 'fflate';

it('emphasises the instruction, keeps its exception and does not reinterpret structured evidence',async()=>{
  const item={id:'item',heading:'Match the ticket',kind:'text' as const,text:'Compare the batch code. Hold <unmatched> tickets for review.'};
  const brief:ConvReport={id:'signed',title:'Shift brief',sections:[item],at:3,updated:3,form:'report',purpose:'briefing',version:1};
  const html=await reportHtml({report:brief,results:new Map(),charts:new Map(),printed:'Today'}).text();
  expect(html).toContain('<strong>Compare the batch code.</strong>');
  expect(html).toContain('Hold &lt;unmatched&gt; tickets for review.');
  const xml=strFromU8(unzipSync(reportDocx(brief,new Map(),'Today'))['word/document.xml']);
  expect(xml).toContain('Compare the batch code.');
  expect(xml).toContain('Hold &lt;unmatched&gt; tickets for review.');
  for (const text of ['Time | Code','1. Follow the approved method.','Code _____'])
    expect(leanReading(brief,{...item,text})).toBeUndefined();
  const words='Check against 1.25 kg. '+('Retain this instruction in the appendix. '.repeat(54))+'Exception at the end.';
  const slides=readingSlides(leanReading(brief,{...item,text:words})!);
  expect(slides.length).toBeGreaterThan(4);
  expect(slides.flat().join(' ')).toBe(words);
  expect(slides[0][0]).toBe('Check against 1.25 kg.');
});

it('keeps the agreed process as an editable visual sequence in Word, without losing amounts or conditions',async()=>{
  const item={id:'steps',heading:'Team handover',kind:'process' as const,text:'1. Agree the shift priority.\n2. Match the batch ticket & blue tub.\n3. Escalate <unmatched> tickets to the lead.'};
  const brief:ConvReport={id:'handover',title:'Team handover guide',sections:[item],at:3,updated:3,form:'report',purpose:'training',version:1};
  const html=await reportHtml({report:brief,results:new Map(),charts:new Map(),printed:'Today'}).text();
  expect(html).toContain('aria-label="Process sequence"');
  expect(editableProcess(brief,item)).toHaveLength(3);
  expect(editableProcess(brief,{...item,ownPage:true})).toBeUndefined();
  expect(editableProcess(brief,{...item,unbacked:['3 kg']})).toBeUndefined();
  expect(editableProcess(brief,{...item,evidence:['result']})).toBeUndefined();
  expect(editableProcess(brief,{...item,text:'only one step'})).toBeUndefined();
  const xml=strFromU8(unzipSync(reportDocx(brief,new Map(),'Today'))['word/document.xml']);
  expect(xml).toContain('<w:tbl>');
  expect(xml.match(/<w:tr>/g)).toHaveLength(3);
  expect(xml.indexOf('Agree the shift priority.')).toBeLessThan(xml.indexOf('Match the batch ticket &amp; blue tub.'));
  expect(xml.indexOf('Match the batch ticket &amp; blue tub.')).toBeLessThan(xml.indexOf('Escalate &lt;unmatched&gt; tickets to the lead.'));
  expect(xml).toContain('Escalate &lt;unmatched&gt; tickets to the lead.');
  const quantity={...item,text:'1.5 kg first\n2.5 kg second'};
  const quantityXml=strFromU8(unzipSync(reportDocx({...brief,sections:[quantity]},new Map(),'Today'))['word/document.xml']);
  expect(quantityXml).toContain('1.5 kg first');
  expect(quantityXml).toContain('2.5 kg second');
});

describe('Lean assignments for the floor', () => {
  const section = (heading:string, text:string) => ({id:heading,kind:'text' as const,heading,text});
  const purpose = section('Weekly brief','Choose a changeover to investigate.');
  const tasks = section('Assembly','| Action | Evidence |\n| --- | --- |\n| Test a possible cause | Record start and finish |');
  const review = section('Review','Test a suspected delay against the release log.');
  const brief:ConvReport = {...report, title:'First order delay', form:'report', sections:[purpose,tasks,review]};
  const sheet = section('Time one wait per row.','| Order | Wait (min) |\n| --- | --- |\n| ___ | ___ |');
  const pack = [{...purpose,heading:'Investigation pack'},tasks,review,sheet];

  it('keeps a short assignment on one landscape A3 with its review and edition', async () => {
    const {jsPDF} = await import('jspdf');
    const {assignmentPaper}=await import('../assignmentPaper');
    const page=new jsPDF({orientation:'landscape',unit:'pt',format:'a3'});
    expect(assignmentPaper(page,brief,'Monday')?.size).toBeGreaterThan(0);
    expect(page.getNumberOfPages()).toBe(1);
    expect(page.internal.pageSize.width).toBeCloseTo(1190.55,1);
    expect(page.output()).toContain('(Test a suspected delay against the release log.)');
    expect(page.output()).toContain('(EDITION 1)');
  });
  it('hands the whole job back to the standard report for evidence, photos or overflow',async()=>{
    const {jsPDF}=await import('jspdf');
    const {assignmentPaper}=await import('../assignmentPaper');
    for(const extra of [{evidence:['R1']},{unbacked:['41']},{heading:'Assembly '.repeat(60)}]){
      const page=new jsPDF({orientation:'landscape',unit:'pt',format:'a3'});
      const sections=[...pack,{...tasks,...extra},review,sheet];
      expect(assignmentPaper(page,{...brief,sections},'Monday')).toBeUndefined();
      expect(page.output()).not.toContain('3C REVIEW');
    }
  });
  it('refuses incomplete groups and never paints over a measurement', async()=>{
    const {readAssignment,assignmentInstructions}=await import('../assignmentPlan');
    expect(readAssignment(pack)?.groups[0].record?.headings).toEqual(['Order','Wait (min)']);
    expect(readAssignment(pack.slice(0,-1))).toBeUndefined();
    expect(readAssignment([...pack,tasks])).toBeUndefined();
    expect(readAssignment([...pack.slice(0,-1),{...sheet,text:sheet.text.replace('___','actual')}])).toBeUndefined();
    expect(assignmentInstructions('Make the weekly brief into slides')).toBe('');
    expect(assignmentInstructions('Use A4 for a meeting agenda')).toBe('');
  });
  it('expands only the blank records in the editable copy and requests repair for a missing review',async()=>{
    const {fitDocumentSections}=await import('../../../colleague/documentDesign');
    const request='Make an investigation pack with 6 blank rows for each area';
    const result=fitDocumentSections(request,'investigation pack',pack);
    expect(result.gap).toBeFalsy();
    const missing = fitDocumentSections(request,'investigation pack',[
      ...pack,section('Next area',tasks.text.replace('Test a possible cause','Trace the order')),
      section('Review','Check the records.'),sheet
    ]);
    expect(missing.gap).toMatch(/Next area.*explanation/);
    expect(result.sections[1]).toEqual(tasks);
    expect(result.sections[3].text?.split('\n')).toHaveLength(8);
    expect(fitDocumentSections(request,'investigation pack',[pack[0],tasks,sheet]).gap).toMatch(/review/);
  });
});
