import {afterEach,expect,it,vi} from 'vitest';
import {invokeColleague} from '../../colleagueAsk';
import * as tracker from '../tracker';
import {compose,type WorkspaceDraft} from '../workspaceDraft';

vi.mock('../../colleagueAsk',()=>({invokeColleague:vi.fn()}));
vi.mock('../../../lib/activeClient',()=>({activeClientNow:async()=>({client:'Mill'})}));
vi.mock('../CustomerFiles',()=>({customerFiles:async()=>[]}));
afterEach(()=>{vi.restoreAllMocks();});

function session(extra:Partial<tracker.Plan>={}){
  const base:tracker.Stream={id:'shift',owner_id:'owner',customer:'mill',revision:3,title:'Shift control',
    plan:{...tracker.emptyPlan(),kind:'tree',outcome:'Resolve repeat stops',conditions:[{id:'stops',text:'Losses are visible'}],
      steps:[{id:'log',condition:'stops',what:'Record stops by machine'}],...extra}};
  let current:WorkspaceDraft={owner:'owner',customer:'mill',base,title:base.title,plan:base.plan,dirty:false};
  const persist=vi.fn(async(d:WorkspaceDraft)=>({...base,plan:d.plan,revision:4}));
  const send=(words:string)=>compose({owner:'owner',client:'Mill',rows:[base],current,history:[],
    replace:d=>{if(d)current=d;},persist},words,new AbortController().signal);
  const collections=vi.spyOn(tracker,'loadCollections').mockResolvedValue([]);
  return {send,collections,persist,draft:()=>current};
}

function reply(columns:string[]){
  vi.mocked(invokeColleague).mockResolvedValueOnce({ok:true,reply:JSON.stringify({
    reply:'Record one stop per row.',material:{title:'Line study',pages:[{heading:'Stops',body:'Time each stop.',columns}]}
  })});
}

it('drafts, revises and saves a branch sheet without fetching unrelated collections',async()=>{
  const s=session();
  reply(['Machine','Seconds']);
  await s.send('Make me a line study for branch 1.1');
  reply(['Machine','Seconds','Location']);
  await s.send('Add a location column');
  expect(s.persist).not.toHaveBeenCalled();
  await s.send('Save it in Documents');
  expect(s.persist).toHaveBeenCalledTimes(1);
  expect(s.persist.mock.calls[0][0].plan.materials?.[0]).toMatchObject({
    origin:{node:'log',links:0},pages:[{columns:['Machine','Seconds','Location']}]
  });
  expect(s.collections).not.toHaveBeenCalled();
});

it('rechecks an existing evidence link and refuses to save when its edition changes',async()=>{
  const s=session({evidenceLinks:{log:['record']}});
  const finding={key:'record',kind:'File',name:'Stop card',file:{id:'sheet',name:'card.pdf',size:12},at:100,excerpt:''};
  const evidence=(at:number):tracker.Stream=>({id:'proof',owner_id:'owner',customer:'mill',revision:1,title:'Evidence',
    plan:{...tracker.emptyPlan(),collection:{type:'evidence',title:'Evidence',entries:[{...finding,at}]}}});
  s.collections.mockResolvedValueOnce([evidence(100)]).mockResolvedValueOnce([evidence(200)]);
  reply(['Machine','Seconds']);
  await s.send('Make me a line study for branch 1.1');
  expect(s.draft().plan.materials?.[0].origin?.links).toBe(1);
  expect(await s.send('Save it in Documents')).toMatch(/linked item has changed/i);
  expect(s.persist).not.toHaveBeenCalled();
  expect(s.collections).toHaveBeenCalledTimes(2);
});
