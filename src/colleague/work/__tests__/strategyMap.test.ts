import {describe,it,expect} from 'vitest';
import {activeTrees,buildStrategy,connect,forRoom,pickId,strategyLayout,routeKey,type MapConfig} from '../strategyMap';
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
  approved.add(pickId('A','sample','result',1));
  expect(html()).toContain('One &lt;script&gt;');
  expect(html()).toContain('Worse · New feeder');
  expect(html()).not.toContain('Baseline ·');
});
