import {afterEach,expect,it,vi} from 'vitest';
import * as db from '../../../db/core';
import * as tracker from '../tracker';
import {fileMaterial,filedMaterial} from '../fileMaterial';
import {indexFor} from '../workspaceLinks';
import type {Material} from '../workAdvice';

const scope=vi.hoisted(()=>({owner:'owner',client:'Mill'}));
vi.mock('../../../cloud/client',()=>({supabase:{auth:{getSession:async()=>({data:{session:{user:{id:scope.owner}}}})}}}));
vi.mock('../../../lib/activeClient',()=>({activeClientNow:async()=>({client:scope.client})}));
vi.mock('../CustomerFiles',()=>({customerFiles:async()=>[]}));
afterEach(()=>{vi.restoreAllMocks();scope.owner='owner';scope.client='Mill';});

function setup(){
  vi.spyOn(db,'signalData').mockImplementation(()=>{});
  const page={heading:'Handovers',body:'Log the stop.',question:'Who checks?',answer:'PRIVATE trainer key',
    board:{lines:['Press'],kpis:['Minutes'],notes:'PRIVATE notes'},other:'PRIVATE context'};
  const item:Material={id:'older',title:'Shift check',pages:[page],
    origin:{title:'PRIVATE business plan',at:'2026-01-01',revision:2,links:0}};
  const newer={...item,id:'newer',pages:[{...page,body:'New wording'}]};
  const row:tracker.Stream={id:'source',owner_id:'owner',customer:'mill',revision:4,title:'PRIVATE tree',
    plan:{...tracker.emptyPlan(),kind:'tree',note:'PRIVATE journal',materials:[newer,item]}};
  const rows=vi.spyOn(tracker,'workspaceRows').mockResolvedValue([row]);
  const folders=vi.spyOn(tracker,'loadCollections').mockResolvedValue([]);
  const save=vi.spyOn(tracker,'saveWork').mockImplementation(async(owner,client,title,plan,before)=>{
    const saved={id:'folder',owner_id:owner,customer:client.toLowerCase(),title,plan,revision:(before?.revision??0)+1};
    folders.mockResolvedValue([saved]);return saved;
  });
  const file=(material=item,base=row)=>fileMaterial('owner','Mill',base,material);
  return {row,item,newer,file,rows,folders,save};
}

it('files the chosen older edition as a private snapshot and leaves it out of chat evidence',async()=>{
  const {file,save}=setup();
  const {finding,existing}=await file();
  expect(existing).toBe(false);
  expect(finding.name).toContain('Shift check · Revision 2');
  expect(finding.file).toBeUndefined();
  expect(finding.excerpt).toBe('');
  expect(JSON.stringify(save.mock.calls[0][3])).not.toMatch(/PRIVATE|New wording/);
  expect(filedMaterial(JSON.parse(JSON.stringify(finding)))).toEqual({id:'older',title:'Shift check',pages:[
    {heading:'Handovers',body:'Log the stop.',question:'Who checks?',answer:'',board:{lines:['Press'],kpis:['Minutes']}}
  ]});
  expect((await indexFor('owner','Mill',[])).findings).toEqual([]);
});

it('deduplicates by edition across unrelated saves while allowing another edition of the same title',async()=>{
  const {file,save,row,rows,item,newer}=setup();
  const studio={...row,plan:{...row.plan,kind:'work' as const,collection:{type:'studio' as const,title:'Document',entries:[]}}};
  rows.mockResolvedValue([studio]);
  const first=await file(item,studio);
  const next={...studio,revision:5};
  rows.mockResolvedValue([next]);
  expect(await file(item,next)).toEqual({...first,existing:true});
  expect(save).toHaveBeenCalledTimes(1);
  expect((await file(newer,next)).existing).toBe(false);
  expect(save.mock.calls[1][3].collection?.entries).toHaveLength(2);
  expect(save.mock.calls[1][4]?.revision).toBe(1);
});

it('rejects changed, deleted, ambiguous or out-of-scope sources and unsaved page changes',async()=>{
  const {file,row,item,rows,save}=setup();
  for(const changed of [{...row,revision:5},{...row,owner_id:'other'},{...row,customer:'elsewhere'},
    {...row,plan:{...row.plan,deletedOn:'today'}},{...row,plan:{...row.plan,materials:[]}},
    {...row,plan:{...row.plan,materials:[item,item]}}]){
    rows.mockResolvedValueOnce([changed]);
    await expect(file()).rejects.toThrow();
  }
  await expect(file({...item,pages:[{...item.pages[0],body:'Unsaved'}]})).rejects.toThrow();
  expect(save).not.toHaveBeenCalled();
});

it('stops on an account or customer switch during the storage checks',async()=>{
  const {file,row,rows,save}=setup();
  rows.mockImplementationOnce(async()=>{scope.owner='someone else';return [row];});
  await expect(file()).rejects.toThrow();
  scope.owner='owner';
  rows.mockImplementationOnce(async()=>{scope.client='Another';return [row];});
  await expect(file()).rejects.toThrow();
  expect(save).not.toHaveBeenCalled();
});

it('does not confirm a write if storage omits the snapshot',async()=>{
  const {file,save,row}=setup();
  save.mockImplementationOnce(async(_owner,_client,_title,plan)=>{
    const collection=plan.collection!;
    const entries=collection.entries.map(({key,at,name,kind,excerpt})=>({key,at,name,kind,excerpt}));
    return {...row,plan:{...plan,collection:{...collection,entries}}};
  });
  await expect(file()).rejects.toThrow(/check the saved document/);
});

it('honours cancellation while the saved version is being checked',async()=>{
  const {item,row,rows,save}=setup();
  const controller=new AbortController();
  rows.mockImplementationOnce(async()=>{controller.abort();return [row];});
  await expect(fileMaterial('owner','Mill',row,item,controller.signal)).rejects.toThrow();
  expect(save).not.toHaveBeenCalled();
});
