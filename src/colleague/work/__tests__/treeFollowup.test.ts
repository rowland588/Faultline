import {beforeEach,describe,expect,it,vi} from 'vitest';
import {compose,type Choice,type WorkspaceDraft} from '../workspaceDraft';
import {emptyPlan,type Stream} from '../tracker';
import {invokeColleague} from '../../colleagueAsk';

vi.mock('../../colleagueAsk',()=>({invokeColleague:vi.fn()}));
vi.mock('../../../lib/activeClient',()=>({activeClientNow:async()=>({client:'Plant'})}));
const ask=vi.mocked(invokeColleague);
const tree=(title:string):Stream=>({id:title,title,owner_id:'owner',customer:'plant',revision:3,
  plan:{...emptyPlan(),kind:'tree',note:'PRIVATE NOTE',conditions:[{id:'stops',text:'Stop losses are visible'}]}});
const question='What do you think of the Shift basics lever tree?';
const suggestion='Add a check that the next shift knows who to call if the fault recurs.';
const review=['You · '+question,'Luna · '+suggestion];

function session(){
  const shift=tree('Shift basics'),other=tree('Unrelated design');
  const rows=[other,shift,tree('Basics'),{...shift,id:'foreign',customer:'elsewhere'}];
  let current:WorkspaceDraft|undefined,choice:Choice|undefined;
  const history:string[]=[];
  const persist=vi.fn(async(d:WorkspaceDraft)=>({...d.base!,revision:4,plan:d.plan}));
  return {history,shift,other,persist,current:()=>current,send:async(words:string)=>{
    const reply=await compose({owner:'owner',client:'Plant',rows,current,choice,history,persist,
      choose:v=>{choice=v;},replace:v=>{current=v;}},words,new AbortController().signal);
    if(reply)history.push('You · '+words,'Luna · '+reply);
    return reply;
  }};
}

describe('Continue a Lever Tree design discussion in My work',()=>{
  beforeEach(()=>{
    ask.mockReset();
    ask.mockResolvedValue({ok:true,reply:JSON.stringify({reply:'Proposed step.',
      edits:[{op:'add',at:'1',text:'At handover, confirm who to call on recurrence.'}]})} as Awaited<ReturnType<typeof invokeColleague>>);
  });
  it('keeps building the active objective when the brief mentions its name and branches',async()=>{
    const row=tree('Operational business control');
    row.plan.objective=true;
    const current={owner:'owner',customer:'plant',title:row.title,plan:row.plan,base:row,dirty:false};
    await compose({owner:'owner',client:'Plant',rows:[row],current,objective:row.id,history:[],persist:vi.fn(),replace:vi.fn(),preview:vi.fn()},
      'Look at my Operational business control objective. Help me design the Tier 1 meeting system, create the supporting documentation and connect everything to the relevant branches.',new AbortController().signal);
    expect(ask.mock.calls[0]?.[0].workspace).toBe('objective');
  });
  it('reviews the named saved tree while another is open and carries the correction into an unsaved proposal',async()=>{
    const s=session();
    await s.send('Open the Unrelated design lever tree');
    expect(s.current()?.base).toBe(s.other);
    expect(await s.send(question)).toBeUndefined(); // TreeTalk answers in discussion mode.
    s.history.push(...review);
    const correction='How would you improve that wording?';
    expect(await s.send(correction)).toBeUndefined();
    s.history.push('You · '+correction,'Luna · Specify the handover time.');
    expect(ask).not.toHaveBeenCalled();
    await s.send('Yes, do that.');
    const sent=JSON.stringify(ask.mock.calls[0][0]);
    expect(sent).toContain(suggestion);
    expect(sent).toContain('Specify the handover time');
    expect(sent).not.toMatch(/Unrelated design|PRIVATE NOTE/);
    expect(s.current()?.base).toBe(s.shift);
    expect(s.current()?.dirty).toBe(true);
    expect(s.persist).not.toHaveBeenCalled();
    await s.send('Save the changes');
    expect(s.persist).toHaveBeenCalledTimes(1);
    expect(s.persist.mock.calls[0][0].base).toBe(s.shift);
  });
  it('keeps the original advice through a title choice and checks the offered revision',async()=>{
    for(const stale of [false,true]){
      const s=session();
      s.history.push('You · Review my lever tree.','Luna · '+suggestion);
      expect(await s.send('Yes, do that.')).toMatch(/Which lever tree/);
      expect(ask).not.toHaveBeenCalled();
      if(stale)s.shift.revision++;
      const reply=await s.send('Shift basics');
      if(stale){
        expect(reply).toMatch(/changed/);
        expect(ask).not.toHaveBeenCalled();
      }else{
        expect(s.current()?.base).toBe(s.shift);
        expect(JSON.stringify(ask.mock.calls[0][0])).toContain(suggestion);
        ask.mockClear();
      }
      expect(s.persist).not.toHaveBeenCalled();
    }
  });
  it('leaves unsaved work alone when the discussion is about another tree',async()=>{
    const s=session();
    await s.send('Open the Unrelated design lever tree');
    await s.send('Rename it to Engineering');
    s.history.push(...review);
    expect(await s.send('Yes, do that.')).toMatch(/unsaved/);
    expect(s.current()?.title).toBe('Engineering');
    expect(ask).not.toHaveBeenCalled();
  });
  it.each(['What time is the meeting?','Between us, hold the draft.'])('does not reach across “%s” to apply stale advice',async words=>{
    const s=session();
    await s.send('Open the Unrelated design lever tree');
    s.history.push(...review,'You · '+words,'Luna · Understood.');
    await s.send('Yes, do that.');
    expect(ask).not.toHaveBeenCalled();
    expect(s.current()?.base).toBe(s.other);
    expect(s.current()?.dirty).toBe(false);
  });
});
