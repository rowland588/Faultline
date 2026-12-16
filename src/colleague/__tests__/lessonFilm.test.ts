import { describe, expect, it } from 'vitest';
import { exampleShift, filmHtml, filmPlan, filmRequest } from '../lessonFilm';
import { findLibraryFilm } from '../filmLibrary';

describe('a film from an ask', () => {
  it('hears a film ask and ignores a film jam', () => {
    expect(filmRequest('Luna, make me an educational video on OEE')?.subject).toBe('OEE');
    expect(filmRequest('Make an animation about 5S')?.subject).toBe('5S');
    expect(filmRequest('Turn that into a training video')?.ofThis).toBe(true);
    expect(filmRequest('Animate this')?.ofThis).toBe(true);
    expect(filmRequest('Make a film of this')?.ofThis).toBe(true);
    expect(filmRequest('The film jammed on the wrapper')).toBeUndefined();
  });

  it('puts the loss engine’s figures in the OEE film only', () => {
    const report = exampleShift();
    const html = filmHtml('Teaching film · an example shift', [{
      kicker: 'One figure', title: 'OEE', figure: `${Math.round(report.oee * 1000) / 10}%`,
      body: `${report.availableMinutes} minutes available`, say: `OEE of ${Math.round(report.oee * 1000) / 10} percent from ${report.availableMinutes} minutes.`,
    }]);
    expect(report.availableMinutes).toBe(390);
    expect(report.shortPacks).toBe(5500);
    expect(html).toContain('71.8%');
    expect(html).toContain('390 minutes available');
    expect(html).toContain('OEE of 71.8 percent from 390 minutes.');
    const oee = filmPlan({ subject: 'OEE', ofThis: false });
    expect(oee?.scenes.some(scene => scene.figure === '71.8%')).toBe(true);
    const lesson = filmPlan({ subject: '5S', ofThis: false });
    expect(lesson?.title).toMatch(/5S/i);
    expect(lesson?.scenes.some(scene => /71\.8%/.test(scene.figure))).toBe(false);
    expect(lesson?.scenes[0]?.say).toMatch(/not your line/i);
    expect(filmPlan({ subject: 'underwater basket weaving', ofThis: false })).toBeUndefined();
    expect(findLibraryFilm('5 whys')?.title).toMatch(/5 Whys/);
    expect(findLibraryFilm('oee')?.title).toMatch(/OEE/);
    expect(findLibraryFilm('sensors for a robot')).toBeUndefined();
  });
});

import { chartFilmPlan } from '../lessonFilm';
import { savedFilmPreview } from '../lessonFilmPlayer';
import type { ColleagueTurn } from '../conversation';
import type { Chart, DataResult } from '../../lib/data/outputs';

const signed = (id: string, values: (number|null)[]): DataResult => ({
  id, title: id, at: 1, source: { kind: 'dataset', id, name: id }, query: {},
  result: { sheet: id, measures: ['Variance'], groupBy: ['Shift'], rowsScanned: values.length, rowsMatched: values.length,
    groupsTotal: values.length, groups: values.map((v,i) => ({ key: [i === 0 ? 'Night shift – sealing and inspection' : 'Crew '+i], values: [v], refs: [], rows: 1 })),
    totals: [], skipped: [], notes: [] },
});
const records = [signed('R1',[-8,0,null,12]),signed('R2',[-2,3,4,9]),signed('R3',[7])];
const charts: Chart[] = [
  { id: 'C1', at: 1, versions: [
    { resultId: 'R1', measure: 0, type: 'line', title: 'Signed variance', unit: 'kg', compareResultId: 'R2', compareLabel: 'Plan', target: 6, xLabel: 'Shift', yLabel: 'Variance' },
    { resultId: 'R3', measure: 0, type: 'pie', title: 'Edited later' },
  ] },
  { id: 'C2', at: 1, versions: [{ resultId: 'R3', measure: 0, type: 'bar', title: 'One reading' }] },
];
function reply(id: string, refs: string[]): ColleagueTurn {
  return { id, kind:'reply', who:'Luna', at:1, used:[{name:'make_chart',kind:'local',status:'done',callId:id,title:'Chart',says:'Chart drawn',at:1,
    refs:refs.map(id=>({id,kind:'chart',label:id,href:''}))}] };
}
describe('films made from the selected work', () => {
  it('retains each selected version and order, signed series, gaps, comparison and single-reading charts', () => {
    const turns = [reply('first',['C1@1','C2@1']),reply('later',['C1@2'])];
    const plan = chartFilmPlan({charts,results:records,turns},{turnId:'first'});
    if ('why' in plan) throw Error(plan.why);
    expect(plan.scenes.map(s=>s.title)).toEqual(['Signed variance','One reading']);
    expect(plan.scenes[0].chart?.series.values).toEqual([-8,0,null,12]);
    expect(plan.scenes[0].chart?.series.compare).toEqual([-2,3,4,9]);
    expect(plan.scenes[1].chart?.series.values).toEqual([7]);
    const html = filmHtml(plan.title,plan.scenes);
    for (const t of ['<img','Night shift – sealing and inspection','-8 kg','Not recorded','Plan','Target 6 kg','One reading']) expect(html).toContain(t);
    expect(chartFilmPlan({charts,results:records,turns},{turnId:'first',oneChart:true})).toHaveProperty('why', expect.stringContaining('Which chart'));
    expect(chartFilmPlan({charts,results:records,turns},{chartId:'C1@2'})).toHaveProperty('scenes.0.title','Edited later');
    expect(chartFilmPlan({charts,results:records,turns:[reply('lost',['C1@8'])]})).toHaveProperty('why',expect.stringContaining('no longer available'));
    expect(chartFilmPlan({charts,results:records})).toHaveProperty('why',expect.stringContaining('several charts'));
    const pareto = chartFilmPlan({charts:[{id:'P',at:1,versions:[{resultId:'R1',title:'Net change',measure:0,type:'pareto'}]}],results:records});
    if ('why' in pareto) throw Error(pareto.why);
    expect(pareto.scenes[0].say).not.toMatch(/%/);
    expect(filmHtml(pareto.title, pareto.scenes)).toContain('Shown as bars');
    expect(filmRequest('Animate these charts')).toMatchObject({ofThis:true});
    expect(filmRequest('Animate the Signed variance chart')).toMatchObject({oneChart:true,subject:'Signed variance'});
  });
  it('regenerates a trusted player from validated, explicitly stored film data', async () => {
    const s = {title:'</script><img src=x onerror=boom()>',kicker:'Scene',body:'',figure:'',say:'Listen'};
    const html = filmHtml(s.title,[s]);
    expect(await savedFilmPreview(html)).toBeUndefined();
    const regenerated = await savedFilmPreview(html.replace('</head>', '<script>dangerous()</script></head>'),'lesson-film');
    expect(regenerated).toBe(html);
    expect(regenerated).not.toContain('<img src=x');
    expect(await savedFilmPreview(html.replace('"say":"Listen"','"say":3'),'lesson-film')).toBeUndefined();
    expect(await savedFilmPreview('<script>dangerous()</script>','lesson-film')).toBeUndefined();
  });
});

import {documentScenes,selectLesson} from '../documentFilm';
import type {ConvReport} from '../../lib/data/outputs';
import {discussionGap,writingRequest,writingGuidance,visualDraftGap} from '../knowledgeDocuments';

describe('The same brief through document and teaching film',()=>{
  const report:ConvReport={id:'R',version:3,title:'A shift briefing',form:'report',purpose:'training',at:1,updated:2,sections:[
    {id:'a',kind:'text',heading:'Match the label',text:'Check the product code. Do not release a mismatch.'},
    {id:'b',kind:'text',heading:'Practice',text:'Which code should match?'},
    {id:'c',kind:'text',heading:'Review',text:'Compare the product code with the approved label.'},
  ]};
  it('uses the current edition only, including the second sentence, and pauses for practice',async()=>{
    expect(writingRequest("Turn what we agreed into training for tonight's shift.")?.kind).toBe('training');
    for(const phrase of ['Turn this training document into a video','Make me a film from that handout','Convert the briefing to a short video'])
      expect(filmRequest(phrase)?.document).toBe(true);
    expect(filmRequest('Do not turn this training document into a video')).toBeUndefined();
    const choice=selectLesson([report],['R@3']);
    expect(choice).toEqual({id:'R',version:3});
    const scenes=documentScenes(report)!;
    expect(scenes[0].say).toContain('Do not release a mismatch.');
    expect(scenes[1].pauseForAnswer).toBe(true);
    expect(scenes[2].kicker).toContain('Edition 3');
    const html=filmHtml(report.title,scenes);
    expect(await savedFilmPreview(html,'lesson-film')).toBe(html);
  });
  it('does not guess at a source, substitute a newer document, or drop non-text evidence',()=>{
    const reports=[report,{...report,id:'S'}];
    expect(selectLesson(reports)).toBeUndefined();
    for(const selection of [[],['R@2'],['outside'],['R','S']])expect(selectLesson(reports,selection)).toBeUndefined();
    expect(documentScenes({...report,purpose:'sop'})).toBeUndefined();
    for(const extra of [{unbacked:['200']},{text:'|this|is a table|'},{chartId:'chart'},{text:'O'.repeat(370)}])
      expect(documentScenes({...report,sections:[{...report.sections[0],...extra}]})).toBeUndefined();
  });
});

it('checks replaced instructions against recent user evidence and allows a later reversal',()=>{
  const turns=['Quarantine racks go to bay four.','Replace bay four with bay six.'];
  const old=[{text:'Take quarantine racks to bay four.'}];
  expect(discussionGap(turns,old)).toMatch(/superseded/);
  expect(discussionGap(turns,[{text:'Take quarantine racks to bay six.'}])).toBeUndefined();
  expect(discussionGap([...turns,'Change bay six to bay four.'],old)).toBeUndefined();
  expect(discussionGap(turns,[{text:'Count the racks in bay fourteen.'}])).toBeUndefined();
  expect(discussionGap(['Should we replace bay four with bay six?'],old)).toBeUndefined();
});

it('uses lean guidance by default, separates shift needs from full courses and keeps source wording',()=>{
  for(const kind of ['brief','document','training','presentation'])
    expect(writingGuidance(kind)).toContain('lean manufacturing and visual management');
  expect(writingGuidance('presentation','Management review')).toContain('next decision');
  expect(writingGuidance('training','Tonight')).toContain('one usable page');
  expect(writingGuidance('training','Full training manual')).toContain('complete method');
  const dense=[{kind:'text' as const,text:'Long paragraph. '.repeat(60)}];
  expect(visualDraftGap('Training guide',dense)).toMatch(/dense paragraph/);
  expect(visualDraftGap('Verbatim copy',dense)).toBeUndefined();
});
