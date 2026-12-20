import {describe,it,expect} from 'vitest';
import {sameLinkSource,activeTrees,buildStrategy,connect,forRoom,pickId,resultPick,strategyLayout,routeKey,type MapConfig} from '../strategyMap';
import type {Plan,Stream} from '../tracker';

const make=(id:string,extra:Partial<Plan>={}):Stream=>({
  id,customer:'mill',owner_id:'owner',revision:1,title:id,
  plan:{kind:'tree',next:'',status:'Active',note:'private notes',actions:[],history:[],dashboard:'',review:'',
    outcome:'Protect quality',conditions:[{id:'condition',text:'Consistent weight'}],
    steps:[{id:'sample',condition:'condition',what:'Sample weights'}],...extra},
});
const work=make('Private task',{kind:'work',outcome:undefined,conditions:[],steps:[]});
const rows=['A','B','C','D'].map(id=>make(id));
const empty={links:[]};
const graph=(config:MapConfig)=>buildStrategy(rows,'owner','Mill',config,new Map());
const trees=graph(empty).trees;
const edge=(parent:string,child:string)=>({parent,branch:'sample',child,focus:'condition'});
describe('Customer strategy',()=>{
  it('checks the reviewed tree even when an edit keeps the same revision and branch IDs',()=>{
    const current=structuredClone(rows);
    expect(sameLinkSource(rows,current,'B')).toBe(true);
    const renamed={...current[1],title:'A different goal'};
    const changed=make('B',{steps:[{id:'sample',condition:'condition',what:'Release the batch'}]});
    const renumbered=make('B',{conditions:[{id:'extra',text:'Other condition'},...rows[1].plan.conditions!]});
    for(const replacement of [renamed,changed,renumbered]){
      const fresh=[current[0],replacement];
      expect(sameLinkSource(rows,fresh,'B')).toBe(false);
      expect(sameLinkSource(rows,fresh,'A')).toBe(true);
    }
  });
  it('keeps connection review on the same live owner, customer and revision',()=>{
    for(const changed of [{...rows[0],owner_id:'other'},{...rows[0],customer:'other'},
      {...rows[0],revision:2},make('A',{deletedOn:'today'}),rows[1]]){
      expect(sameLinkSource(rows,[changed],'A')).toBe(false);
    }
  });

  it('can start in the middle and insert a wider goal on just one route',()=>{
    const shared=connect({master:'B',links:[edge('D','B')]},trees,edge('A','B'),undefined,true);
    expect(shared.master).toBe('A');
    const middle=connect(shared,trees,edge('C','B'),edge('A','B'),true);
    expect(middle.master).toBe('A');
    expect(middle.links).toEqual([edge('D','B'),{...edge('A','C'),focus:'purpose'},edge('C','B')]);
    expect(shared.links).toHaveLength(2);
    expect(rows.map(r=>r.revision)).toEqual([1,1,1,1]);
  });
  it('rejects duplicate, missing and cyclic references at any depth',()=>{
    const chain={links:[edge('B','C'),edge('A','B')]};
    for(const e of [edge('B','C'),edge('Z','C'),edge('C','A'),edge('A','A'),{...edge('A','C'),branch:'missing'}]){
      expect(()=>connect(chain,trees,e)).toThrow();
    }
    expect(()=>connect(chain,trees,edge('D','C'),edge('A','C'),true)).toThrow();
  });
  it('retains links by identity after renaming and hides unavailable endpoints',()=>{
    const e=edge('A','B');
    const cfg={links:[e]};
    const changed=rows.map(s=>s.id==='A'?{...s,title:'Renamed'}:s);
    expect(buildStrategy(changed,'owner','Mill',cfg,new Map()).links.map(routeKey)).toEqual([routeKey(e)]);
    expect(buildStrategy([rows[0],make('B',{conditions:[],steps:[]})],'owner','Mill',cfg,new Map()).links).toEqual([]);
    expect(cfg.links).toHaveLength(1);
  });
  it('excludes another customer, owner, bin, collection and ordinary tasks',()=>{
    const all=[...rows,work,{...make('X'),customer:'elsewhere'},{...make('Y'),owner_id:'other'},
      make('Z',{deletedOn:'2026-09-11'}),make('P',{collection:{type:'presentation',entries:[],title:'Draft'}})];
    expect(activeTrees(all,'owner','Mill')).toEqual(rows);
    expect(activeTrees(all,'','')).toEqual([]);
  });
  it('publishes only chosen trees and individual details, with no private callbacks',()=>{
    const a=make('A',{dependencies:[{node:'condition',stream:work.id}],evidenceLinks:{condition:['photo']},
      grades:{condition:{subject:'Consistent weight',day:'2026-09-11',percent:75}}});
    const data=buildStrategy([a,work,rows[1]],'owner','Mill',{master:'B',links:[edge('A','B')]},
      new Map([['photo',{name:'Scale',excerpt:'Finding',openPrivate:()=>{throw Error();}}]]));
    const yes=new Set([pickId('A','','tree')]);
    expect(forRoom(data,new Set()).trees).toHaveLength(0);
    const first=forRoom(data,yes);
    expect(first.master).toBeUndefined();
    expect(first.links).toHaveLength(0);
    expect(JSON.stringify(first)).not.toMatch(/private notes|Scale|Private task|75%/);
    yes.add(pickId('A','condition','file'));
    yes.add(pickId('A','condition','grade'));
    yes.add(pickId('B','','tree'));
    const approved=forRoom(data,yes);
    expect(approved.links).toHaveLength(1);
    const n=approved.trees[0].points[1];
    expect(n.status).toBe('75%');
    expect(n.work).toEqual([]);
    expect(n.proof[0].name).toBe('Scale');
    expect(n.proof[0]).not.toHaveProperty('openPrivate');
  });
});

it('lays out a shared child once below both parents and independent work apart',()=>{
  const model=graph({master:'A',links:[edge('A','B'),edge('A','C'),edge('B','C')]});
  const layout=strategyLayout(model);
  expect(layout.cards.size).toBe(4);
  expect(layout.cards.get('D')?.section).toBe('Independent');
  expect(layout.cards.get('C')?.y).toBeGreaterThan(layout.cards.get('B')?.y??0);
  expect(strategyLayout(forRoom(model,new Set([pickId('A','','tree')]))).cards.size).toBe(1);
});

import {compareReadings,appendReading,resultLines,type Reading} from '../branchResults';
import {packHtml} from '../mapPack';

const base:Reading={id:'a',date:'2026-07-01',at:'2026-07-01T09:00:00Z',node:'sample',subject:'Sample weights',metric:'Rejects',unit:'kg',per:'tonne',
  higher:false,amount:12,exposure:2,source:'Weigher',basis:'SKU 31',change:''};
const after:Reading={...base,id:'b',baseline:'a',date:'2026-07-02',amount:8,exposure:1,source:'Recheck',change:'New feeder'};
it('normalises before evaluating impact and retains failures and improved trials',()=>{
  const series=[base,after];
  const rows=appendReading(series,{...after,id:'c',exposure:4},'2026-07-03');
  expect(rows).toHaveLength(3);
  expect(series).toHaveLength(2);
  expect(compareReadings(base,after)).toMatchObject({before:6,after:8,direction:'Worse'});
  expect(compareReadings(base,rows[2])).toMatchObject({before:6,after:2,direction:'Improved'});
  expect(compareReadings({...base,amount:0},after)?.percent).toBeUndefined();
  expect(compareReadings({...base,higher:true},{...after,higher:true})?.direction).toBe('Improved');
  expect(resultLines(rows,'sample','Changed subject').join('')).not.toContain('Improved');
  expect(resultLines(rows,'other','Sample weights')).toEqual([]);
});
it('rejects mismatched or indeterminate comparisons',()=>{
  for(const patch of [{basis:'Other'}, {date:'2026-07-16'}, {date:'2026-06-31'}, {node:'other'}, {baseline:'missing'},
    {exposure:0},{exposure:NaN},{amount:Infinity},{amount:-1},{source:''},{unit:'g'},{metric:'Cost'},{per:'shift'},{id:'a'}]){
    expect(()=>appendReading([base],{...after,...patch},'2026-07-05')).toThrow();
  }
});
it('exports the approved projection with escaped wording and without private details',()=>{
  const map=buildStrategy([make('A',{readings:[base,after]}),make('Hidden')],'owner','Mill',empty,new Map());
  const approved=new Set([pickId('A','','tree')]);
  const html=()=>packHtml(forRoom(map,approved),'One <script>','Mill','2026-07-03');
  expect(html()).not.toMatch(/Hidden|Recheck|<script>|private notes/);
  const line=map.trees[0].points.find(n=>n.id==='sample')?.results?.[1];
  if(!line)throw Error('Expected the original reading');
  approved.add(resultPick('A','sample',line,1));
  const fresh=buildStrategy([make('A',{readings:[base,{...after,amount:1}]})],'owner','Mill',empty,new Map());
  expect(JSON.stringify(forRoom(fresh,approved))).not.toContain('Recheck');
  expect(html()).toContain('One &lt;script&gt;');
  expect(html()).toContain('Worse · New feeder');
  expect(html()).not.toContain('Baseline ·');
});

import {block,checkPredecessor,confirmLevel,levelText,needsReview,nextStage,openBlocks,toggleBlock} from '../treeProgress';

describe('Optional standards and obstacles',()=>{
  it('distinguishes a private shared reason from linked work and a separately selected meeting decision',()=>{
    const row=make('Basics',{dependencies:[{node:'condition',stream:work.id}]});
    const p=row.plan;
    expect(openBlocks(p)).toEqual([]);
    expect(levelText(p)).toBe('');
    p.obstacles=block(p,['condition','sample'],'Confidential judgement','Agree the check <today>');
    const id=p.obstacles[0].id;
    p.obstacles=block(p,['condition'],'Another concern','');
    expect(openBlocks(p,'condition')).toHaveLength(2);
    expect(openBlocks(p,'purpose')).toHaveLength(0);
    const map=buildStrategy([row,work],'owner','Mill',empty,new Map());
    const pick=new Set([pickId(row.id,'','tree')]);
    const html=()=>packHtml(forRoom(map,pick),'Review','Mill','Today');
    expect(html()).not.toMatch(/Blocked|Agree the check|concern|judgement/);
    pick.add(pickId(row.id,JSON.stringify(['sample','Agree the check <today>']),'obstacle'));
    expect(html()).toContain('Agree the check &lt;today&gt;');
    expect(html()).not.toMatch(/concern|judgement/);
    p.obstacles=toggleBlock(p,id);
    expect(openBlocks(p,'condition')).toHaveLength(1);
    expect(openBlocks(p,'sample')).toHaveLength(0);
    p.obstacles=toggleBlock(p,id);
    expect(p.obstacles?.[0].events.map(e=>e.closed)).toEqual([false,true,false]);
    expect(p.actions).toEqual([]);
  });
  it('requires a decision backed by every condition and separates successors from departments',()=>{
    const row=make('Basics',{target:2,actions:[{done:true,who:'Someone',what:'Sample',id:'agree',due:''}],
      evidenceLinks:{condition:['log']},grades:{condition:{subject:'Consistent weight',day:'2026-12-18',percent:100}}});
    const p=row.plan;
    expect(levelText(p)).toBe('Working towards Level 2');
    expect(()=>confirmLevel(row,new Map())).toThrow();
    expect(()=>nextStage(row)).toThrow();
    const checks=new Map([['condition','Shift book 7']]);
    p.obstacles=block(p,['purpose'],'Unresolved','');
    expect(()=>confirmLevel(row,checks)).toThrow();
    p.obstacles=toggleBlock(p,p.obstacles[0].id);
    p.awards=confirmLevel(row,checks);
    // PostgreSQL jsonb may return object keys in a different order.
    p.awards[0].basis=p.awards[0].basis.map(({text,id,key})=>({text,id,key}));
    const next=nextStage(row);
    expect(next.predecessor?.tree).toBe(row.id);
    expect(next.conditions?.[0].id).not.toBe('condition');
    expect(next.actions).toEqual([]);
    expect(JSON.stringify(next)).not.toMatch(/Unresolved|log|Shift book|Someone|private notes|grades/);
    expect(next.target).toBeUndefined();
    expect(buildStrategy([row,make('New',next)],'owner','Mill',empty,new Map()).links).toEqual([]);
    expect(()=>checkPredecessor(next,[])).toThrow();
    checkPredecessor(next,[row]);
    p.conditions=[{id:'condition',text:'Changed scope'}];
    expect(needsReview(p)).toBe(true);
    expect(()=>checkPredecessor(next,[row])).toThrow();
    expect(p.awards[0].basis[1].text).toBe('Consistent weight');
    expect(p.awards[0].checks[0].links).toEqual(['log']);
  });
});

import {objectiveMessage,objectiveSummary,requestedPoint,sameFindings} from '../objectives';

it('prepares a selected objective without private diagnoses, internal grades of people or file text',()=>{
  const row=make('Meeting design',{objective:true,discussion:['private chat'],evidenceLinks:{condition:['private-key']}});
  row.plan.obstacles=block(row.plan,['condition'],'Concern about blame','');
  expect(objectiveSummary(row).node).toBe('condition');
  const text=objectiveMessage(row,'Design T1',['You · The meeting lasts eight minutes']);
  expect(text).toContain('eight minutes');
  expect(text).toContain('Consistent weight');
  expect(text).not.toMatch(/private chat|private-key|private notes|Concern about blame/);
});

it('keeps focus on a stable step and distinguishes readings from explicit branch requests',()=>{
  const p=make('Line study',{steps:[{condition:'condition',id:'study',what:'Check weights'}]}).plan;
  expect(requestedPoint(p,'Make me a sheet for branch 1.1','purpose')?.id).toBe('study');
  expect(requestedPoint(p,'Compare waste at 1.1 kg','purpose')?.id).toBe('purpose');
  expect(requestedPoint(p,'See branch 1.2','study')).toBeUndefined();
  expect(requestedPoint(p,'Compare branch 1.1 and branch 1','study')).toBeUndefined();
  const finding={name:'Log',kind:'Report',key:'K',at:123,excerpt:'Unconfirmed'};
  expect(sameFindings([finding],[{...finding,excerpt:'Changed'}])).toBe(false);
  expect(sameFindings([finding],[])).toBe(false);
  expect(sameFindings([finding],[finding])).toBe(true);
});

import {readPhoto,summary} from '../returnedStudy';
it('checks the edition, headings and runs independently, accepts zero and never imputes missing weights',()=>{
  const row=make('study',{materials:[{title:'Waste',id:'abcdef12-123',origin:{node:'condition',title:'Waste',at:'today',links:0,revision:4},
    pages:[{heading:'Table',body:'',question:'',answer:'',columns:['Location','Waste (kg)']}]}]});
  const data={fields:['','','',''],reference:'ABCDEF12',columns:['Location','Waste (kg)'],rows:[[1,'A','0'],[3,'B',''],[4,'C','2.4'],[5,'D','1.1']]};
  const read=(changes:object)=>readPhoto(JSON.stringify({...data,...changes}),row,'photo');
  expect(summary(read({})).totals).toEqual(['Waste (kg) · 3.5 kg recorded (3/4 rows)']);
  expect(summary(read({rows:[[1,'X','?']]})).error).toBeTruthy();
  for(const bad of [{reference:'ABCD0000'},{columns:['Location','Waste (g)']},{rows:[[1,'A','1'],[1,'B','1']]},{rows:[[2,'B']]},{rows:[[11,'X','2']]}])
    expect(()=>read(bad)).toThrow();
});

import {previewExplanation} from '../objectives';
import {studyMethod} from '../studyDesign';
import {branchReturns,reviewStudy} from '../studyReview';
import type {Receipt} from '../returnedStudy';

const form=(columns:string[],values:string[][]):Receipt=>({
  tree:'study',node:'sample',document:'sheet',digest:'abc',page:0,columns,fields:['','','',''],
  original:[{run:1,cells:['A','Bread','999']}],rows:values.map((cells,i)=>({run:i+1,cells}))
});
const waste=(rows:string[][])=>form(['Location','Waste type','Waste (kg)'],rows);
describe('A study on the selected objective',()=>{
  it('only previews a complete, safe first field, including escaped quotes',()=>{
    const words='Group by "source".';
    expect(previewExplanation('{"reply":'+JSON.stringify(words)+',"material":{')).toBe(words);
    for(const bad of ['{"reply":"Group','{"reply":"I have saved it.",','{"material":{"reply":"private",','[{"reply":"bad",',''])
      expect(previewExplanation(bad)).toBe('');
  });
  it('chooses the method for the decision rather than always using a waste form',()=>{
    expect(studyMethod('Make a simple study sheet','Record waste by area')?.name).toBe('Waste at source');
    expect(studyMethod('Compare scrap rate across shifts','')?.name).toBe('Matched mass balance');
    expect(studyMethod('Study actual speed against dough waste','')?.name).toBe('Paired observations');
    expect(studyMethod('Which asset is the constraint? Create a capacity study','Record waste')?.name).toBe('Matched capacity study');
    expect(studyMethod('Study mould changeovers','Record waste')?.name).toBe('Changeover timeline');
    expect(studyMethod('Measure fill weight variation','')?.name).toBe('Time-ordered sampling');
    expect(studyMethod('Process confirmation for our tier meeting','')?.name).toBe('Meeting confirmation');
    expect(studyMethod('SPC for defective units','')?.name).toBe('Fraction nonconforming');
    expect(studyMethod('SPC study of defects per unit','')?.name).toBe('Defects per unit');
    expect(studyMethod('Record the relationship between moisture and thickness on a form','')?.name).toBe('Matched observations');
    expect(studyMethod('Write a meeting agenda','Waste study')).toBeUndefined();
    expect(objectiveMessage(make('A'),'Investigate downtime',[])).toContain('Consolidate overlapping intervals');
  });
  it('reconciles checked entries across locations, measured zeros and decimals',()=>{
    const r=reviewStudy(waste([['Packing','Bread','1.7'],['Sealer','Dough','1.1'],['packing','Bread','0.7'],['Infeed','Bread','0']]))!;
    expect(r.finding).toContain('Packing recorded 2.4 kg of 3.5 kg (68.6%)');
    expect(r.limit).toContain('transferred');
    expect(r.next).toContain('per tonne');
    expect(r.finding).not.toContain('999');
  });
  it('does not rank partial, tied, zero, subtotal or multiple-weight records',()=>{
    for(const r of [
      waste([['A','Bread','1'],['B','Bread','']]),waste([['A','Bread','1'],['B','Dough','1']]),
      waste([['A','Bread','0']]),waste([['A','Bread','2'],['Total','','2']]),
      waste([['A','Bread','1'],['','Dough','0.5']]),
      form(['Location','Waste (kg)','Input (kg)'],[['A','3','100'],['B','5','300']]),
    ])expect(reviewStudy(r)?.finding).not.toContain('largest amount');
    const total=waste([['A','Bread','2'],['B','Dough','1'],['Sub-total','','3']]);
    expect(summary(total).totals?.join(' ')).toContain('No weights have been added');
    expect(summary(total).excerpt).not.toContain('6 kg recorded');
    expect(reviewStudy(form(['Product','Duration (min)'],[['Job','6']]))?.limit).not.toContain('Stops');
    expect(reviewStudy(waste([['A','Bread','?']]))).toBeUndefined();
  });
  it('identifies overlap risk and tests for variation before comparing speed',()=>{
    const press=reviewStudy(form(['Asset','Stop time (min)'],[['Press','8'],['Robot','3']]))!;
    expect(press.finding).toContain('8 min');
    expect(press.limit).toContain('overlap');
    const line=reviewStudy(form(['Location','Speed (rpm)','Waste (kg)'],[['A','230','2'],['B','230','0']]))!;
    expect(line.limit).toContain('no speed contrast');
  });
  it('keeps an analysis local unless selected, matching tree, edition, branch and link',()=>{
    const receipt=waste([['Packing','Bread','2.4'],['Sealer','Dough','1.1']]);
    const item={key:'key',name:'Return',kind:'Upload',at:1,excerpt:'Weighed',receipt};
    const tree=make('study',{evidenceLinks:{sample:['key']},materials:[{title:'Sheet',id:'sheet',
      origin:{title:'X',revision:1,links:0,at:'today',node:'sample',subject:'X'},
      pages:[{heading:'Waste',body:'Weigh it.',question:'',answer:'',columns:receipt.columns}]}]});
    expect(branchReturns(tree,'sample',[item])).toHaveLength(1);
    expect(branchReturns(tree,'condition',[item])).toHaveLength(0);
    expect(branchReturns({...tree,id:'other'},'sample',[item])).toHaveLength(0);
    expect(branchReturns(tree,'sample',[{...item,key:'other'}])).toHaveLength(0);
    expect(branchReturns(tree,'sample',[{...item,receipt:{...receipt,document:'other'}}])).toHaveLength(0);
    expect(objectiveMessage(tree,'What next?',[],undefined,[],'sample')).not.toContain('68.6%');
    expect(objectiveMessage(tree,'What next?',[],undefined,[item],'sample')).toContain('68.6%');
  });
});

