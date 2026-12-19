import {afterEach,beforeEach,describe,expect,it,vi} from 'vitest';
import {invokeColleague} from '../../colleagueAsk';
import * as tracker from '../tracker';
import {compose,type WorkspaceDraft} from '../workspaceDraft';

vi.mock('../../colleagueAsk',()=>({invokeColleague:vi.fn()}));
vi.mock('../../../lib/activeClient',()=>({activeClientNow:async()=>({client:'Plant'})}));
vi.mock('../CustomerFiles',()=>({customerFiles:async()=>[]}));

const ask=vi.mocked(invokeColleague);
const request='Create a shift meeting pack from this lever tree with a board and an escalation log.';
const correction='Add a reply deadline to the escalation log and keep the issue ID on every page.';
const followUp='Build me the shift meeting board, handover sheet and escalation log for these branches';
const review=['You · What do you think of the Shift control lever tree?','Luna · Trace one issue through both pages.'];
const board={heading:'Shift board',body:'Record each stop once.',columns:['Issue ID','Stop','Owner'],at:'1.1'};
const log={heading:'Escalation log',body:'Return the decision to the line.',columns:['Issue ID','Decision'],at:'2'};
const pack=(pages:typeof board[])=>({reply:'Follow each issue from board to decision.',
  material:{title:'Shift meeting',pages}});
const respond=(data:unknown)=>ask.mockResolvedValueOnce({ok:true,reply:JSON.stringify(data)});

function sent(index:number){
  const body=ask.mock.calls[index][0];
  expect(body.workspace).toBe('objective');
  expect(JSON.stringify(body)).not.toMatch(/PRIVATE|Dispatch|OTHER TREE/);
  const text=body.turns[0].text;
  return JSON.parse(text.slice(text.lastIndexOf('\n')+1));
}

async function session(opening:string|null='Shift control'){
  const tree:tracker.Stream={id:'shift',owner_id:'owner',customer:'plant',title:'Shift control',revision:7,
    plan:{...tracker.emptyPlan(),kind:'tree',outcome:'Resolve issues before the next shift',
      conditions:[{id:'visible',text:'Stops are visible'},{id:'decision',text:'The line gets a decision'}],
      steps:[{id:'record',condition:'visible',what:'Record each stop on the board'}],
      note:'PRIVATE diagnosis',discussion:['PRIVATE discussion'],
      obstacles:[{id:'block',nodes:['decision'],reason:'PRIVATE blocker',events:[]}],
      materials:[{id:'previous',title:'Earlier edition',origin:{title:'Shift control',node:'purpose',revision:7,
        at:'2026-12-19',links:0,pages:[{page:0,node:'record',subject:'Record each stop on the board'}]},
        pages:[{heading:'Earlier board',body:'Record open stops.',question:'',answer:'PRIVATE trainer key'}]}]}};
  const other={...tree,id:'dispatch',title:'Dispatch',plan:{...tree.plan,outcome:'OTHER TREE'}};
  const history:string[]=[];
  let current:WorkspaceDraft|undefined;
  const persist=vi.fn(async(d:WorkspaceDraft)=>({...d.base!,plan:d.plan,revision:d.base!.revision+1}));
  const send=async(words:string,edition?:string)=>{
    const reply=await compose({owner:'owner',client:'Plant',rows:[other,tree],current,history,persist,edition,
      preview:vi.fn(),replace:d=>{current=d;}},words,new AbortController().signal);
    if(reply)history.push('You · '+words,'Luna · '+reply);
    return reply;
  };
  if(opening){
    await send('Open the '+opening+' lever tree');
    expect(current?.base?.title).toBe(opening);
  }
  expect(ask).not.toHaveBeenCalled();
  return {tree,other,send,persist,history,read:()=>current!};
}

describe('Draft a meeting pack from a saved Lever Tree outside the objective desk',()=>{
  beforeEach(()=>{
    ask.mockReset();
    vi.spyOn(tracker,'loadCollections').mockResolvedValue([]);
  });
  afterEach(()=>{vi.restoreAllMocks();});

  it('uses the current design discussion and revises one mapped draft before explicit save',async()=>{
    const s=await session();
    s.history.push('You · Between us, PRIVATE concern','Luna · PRIVATE reply',
      'You · Review the Dispatch lever tree.','Luna · OTHER TREE advice',...review);
    respond({...pack([board,log]),changes:{actions:[{what:'Run the meeting'}]},
      privateTask:{at:'1.1',text:'Prepare the board'}});
    await s.send(request);
    const first=sent(0);
    expect(first.prior).toBeUndefined();
    expect(first).toMatchObject({objective:s.tree.title,question:request,focus:'root',discussion:review,
      findings:[],nodes:[{at:'root',text:s.tree.plan.outcome},{at:'1',text:'Stops are visible'},
        {at:'1.1',text:'Record each stop on the board'},{at:'2',text:'The line gets a decision'}]});
    expect(s.read()).toMatchObject({base:s.tree,dirty:true,materialDraft:true,mapPages:true});
    expect(s.read().plan.actions).toEqual([]);

    const revised={...log,columns:[...log.columns,'Reply deadline']};
    respond(pack([board,revised]));
    await s.send(correction);
    expect(sent(1)).toMatchObject({question:correction,prior:[board,log]});
    const materials=s.read().plan.materials!;
    expect(materials).toHaveLength(2);
    expect(materials[0]).toMatchObject({title:'Shift meeting',pages:[{columns:board.columns},{columns:revised.columns}],
      origin:{node:'purpose',revision:8,pages:[{page:0,node:'record'},{page:1,node:'decision'}]}});
    expect(materials[1]).toEqual(s.tree.plan.materials?.[0]);
    expect(s.tree.plan.materials).toHaveLength(1);
    await s.send('Save it?');
    expect(s.persist).not.toHaveBeenCalled();
    await s.send('Save it');
    expect(s.persist).toHaveBeenCalledTimes(1);
    const saved=s.persist.mock.calls[0][0];
    expect(saved.base).toBe(s.tree);
    expect(saved.plan).toEqual({...s.tree.plan,materials});
    expect(s.read().dirty).toBe(false);
  });

  it.each([null,'Dispatch'])('follows the discussed tree when the open title is %s',async opening=>{
    const s=await session(opening);
    s.history.push(...review);
    const handover={heading:'Handover',body:'Check open issues with the next shift.',columns:['Issue ID','Status'],at:'2'};
    respond(pack([board,handover,log]));
    await s.send(followUp);
    expect(sent(0)).toMatchObject({objective:s.tree.title,discussion:review,question:followUp});
    expect(s.read().base).toBe(s.tree);
    expect(s.read().plan.materials?.[0].origin?.pages).toHaveLength(3);
    expect(s.persist).not.toHaveBeenCalled();
  });

  it('keeps an objective reviewed in general chat separate from an unrelated open card',async()=>{
    const s=await session('Dispatch');
    s.tree.plan.objective=true;
    s.history.push(...review);
    respond(pack([board,log]));
    await s.send(followUp);
    expect(sent(0).objective).toBe(s.tree.title);
    expect(s.read().base).toBe(s.tree);
    expect(s.read().plan.objective).toBe(true);
  });

  it('does not treat a board name as a tree reference or silently use the wrong tree',async()=>{
    const s=await session();
    s.other.title='Shift meeting';
    expect(await s.send('Build a shift meeting board for the lever tree called Shutdown')).toMatch(/which lever tree/i);
    expect(ask).not.toHaveBeenCalled();
    respond(pack([board]));
    await s.send('Build a shift meeting board for this lever tree');
    expect(sent(0).objective).toBe(s.tree.title);
    expect(s.read().base).toBe(s.tree);
  });

  it('asks which tree to use when the discussion includes two trees',async()=>{
    const s=await session(null);
    s.history.push('You · Review the Shift control and Dispatch lever trees.','Luna · Which tree do you mean?');
    expect(await s.send(followUp)).toMatch(/which lever tree/i);
    expect(ask).not.toHaveBeenCalled();
    expect(s.persist).not.toHaveBeenCalled();
  });

  it.each(['Shorten the slides',correction])('keeps unchecked saved pages out of “%s”',async words=>{
    const s=await session();
    const before=structuredClone(s.read());
    expect(await s.send(words)).toMatch(/use the pages/i);
    expect(ask).not.toHaveBeenCalled();
    expect(s.read()).toEqual(before);
    expect(s.persist).not.toHaveBeenCalled();
  });

  it('renames only the draft pack, preserving the tree title and previous edition',async()=>{
    const s=await session();
    respond(pack([board,log]));
    await s.send(request);
    const expected=structuredClone(s.read().plan);
    expected.materials![0].title='Morning control';
    await s.send('Rename it to Morning control');
    expect(s.read().title).toBe('Shift control');
    expect(s.read().plan).toEqual(expected);
    expect(s.read().dirty).toBe(true);
    expect(ask).toHaveBeenCalledTimes(1);
    expect(s.persist).not.toHaveBeenCalled();
  });

  it('only sends saved pages when selected and leaves out the trainer key',async()=>{
    const s=await session();
    const revise='Revise the shift meeting pack to include the escalation log.';
    await s.send(revise);
    expect(ask).not.toHaveBeenCalled();
    respond(pack([board,log]));
    await s.send(revise,'previous');
    expect(sent(0).prior).toMatchObject([{heading:'Earlier board',body:'Record open stops.',at:'1.1'}]);
    expect(s.read().plan.materials?.[1]).toEqual(s.tree.plan.materials?.[0]);
    expect(s.persist).not.toHaveBeenCalled();
  });

  it('keeps the earlier draft visible and blocks saving after an invalid correction',async()=>{
    const s=await session();
    respond(pack([board,log]));
    await s.send(request);
    const original=structuredClone(s.read().plan.materials);
    respond(pack([board,{...log,columns:['Issue ID','Issue ID']}]));
    await s.send(correction);
    expect(sent(1).prior).toMatchObject([board,log]);
    expect(s.read().revisionBlocked).toBe(true);
    expect(s.read().plan.materials).toEqual(original);
    await s.send('Save the changes');
    expect(s.persist).not.toHaveBeenCalled();
  });

  it('requires a real destination for every page even without an explicit mapping request',async()=>{
    const s=await session();
    respond(pack([board,{...log,at:'9.1'}]));
    await s.send(request);
    expect(s.read().plan.materials?.[0].origin?.pages).toMatchObject([{page:0,node:'record'}]);
    expect(await s.send('Save it')).toMatch(/branch/i);
    expect(s.persist).not.toHaveBeenCalled();
  });

  it('keeps a board-related step in the tree editor',async()=>{
    const s=await session();
    respond({reply:'Check the board at handover.',edits:[{op:'add',at:'1',text:'Check the board at handover'}]});
    await s.send('Add a step to check the board at handover under condition 1.');
    expect(ask.mock.calls[0][0].workspace).toBe('tree');
    expect(s.read().plan.steps?.[1]).toMatchObject({condition:'visible',what:'Check the board at handover'});
    expect(s.read().plan.materials).toEqual(s.tree.plan.materials);
    expect(s.persist).not.toHaveBeenCalled();
  });
});
