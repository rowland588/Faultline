import { describe, expect, it } from 'vitest';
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

import {leanReading,readingSlides} from '../leanReading';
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
