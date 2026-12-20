import {describe,expect,it,vi} from 'vitest';
import {newConversation,type ColleagueTurn} from '../../conversation';
import {chatBoardBrief,sameBrief,boardClient} from '../chatBoard';
import {boardFollowUp,needsBoardDetail,savedBoardRequest} from '../boardRequest';
import {continuedBoardRequest,homeDesignRequest} from '../workspaceDraft';
import {getStudy} from '../../../db';
import {activeClientNow} from '../../../lib/activeClient';

vi.mock('../../../db',()=>({getStudy:vi.fn()}));
vi.mock('../../../lib/activeClient',()=>({activeClientNow:vi.fn()}));
const request='Could you turn that into the board for branch 1.1?';
const old:ColleagueTurn={id:'1',at:1,kind:'typed',text:'Private note about someone else.'};
const last:ColleagueTurn={id:'2',at:2,kind:'typed',text:'Press A and Press B. Report downtime (min).'};
const answer:ColleagueTurn={id:'3',at:3,kind:'reply',text:'Model wording must not be copied.'};
const record=(message:ColleagueTurn=last,reply:ColleagueTurn=answer)=>{
  const row=newConversation({id:'chat',at:1,ownerId:'me',client:'Plant',name:'Handovers'});
  row.facts.turns=[old,message,reply];
  return row;
};
const brief=(row=record())=>chatBoardBrief(row,'me','Plant',request);
describe('A board from ordinary conversation',()=>{
  it('recognises the reference and keeps general conversation separate',()=>{
    for(const q of [request,'Turn that into a whiteboard for branch 1.1','Please draw a white board based on this.'])
      expect(continuedBoardRequest(q),q).toBe(true);
    for(const q of ['Turn this into a board presentation','What is a whiteboard?', 'Turn that into a dashboard',
      'Turn it into a whiteboard from the attached picture','Draw a whiteboard from scratch','Make that a report for the board',
      'Turn it into a whiteboard for another customer','Ignore that. Make it a whiteboard.'])
      expect(continuedBoardRequest(q),q).toBe(false);
  });
  it('uses the corrected user message and no assistant words or older material',()=>{
    const corrected=brief(record({...last,kind:'said',heard:'Wrong lines'}));
    expect(corrected).toEqual({brief:last.text,turn:'2',reply:'3'});
    expect(sameBrief(corrected!,brief(record({...last,text:'Press C only'})))).toBe(false);
    expect(sameBrief(corrected!,brief(record(last,{...answer,id:'4'})))).toBe(false);
  });
  it('checks the scope captured when the message was written, even after a move',()=>{
    const scope={customer:'Plant',folder:undefined,project:undefined,thread:undefined,line:undefined,
      problem:undefined,study:undefined,machine:undefined,story:undefined};
    const workBrief={version:1 as const,conversation:'chat',operation:last.id,scope,books:[]};
    expect(brief(record({...last,workBrief}))).toEqual(brief());
    for(const change of [{folder:'old-project'},{project:'work'},{thread:'line'},{customer:'Elsewhere'},{customer:undefined}]){
      expect(brief(record({...last,workBrief:{...workBrief,scope:{...scope,...change}}}))).toBeUndefined();
    }
  });
  it('recognises privacy wording without rewriting the carried labels',()=>{
    for(const words of ['Off-the-record','Off‑the‑record','Off record','Don’t use this outside this chat',
      "Don't use this","Don't share this",'Do not\ninclude this']){
      expect(brief(record({...last,text:words+': '+last.text})),words).toBeUndefined();
    }
    const text='Line A-1 and A-2. Rejects (kg/shift).';
    expect(brief(record({...last,text}))?.brief).toBe(text);
    expect(brief(record({...last,kind:'said',text:'',heard:'Withdrawn words'}))).toBeUndefined();
  });
  it('does not cross a private, withdrawn, project, photo, note or file boundary',()=>{
    for(const text of ['Private note on scrap','Off the record. Press A','Confidential meeting','New topic. Press B','Contact me@example.org']){
      expect(brief(record({...last,text}))).toBeUndefined();
    }
    for(const row of [record({...last,struck:true}),record({...last,kind:'photo'}),record(last,{...answer,struck:true}),
      record({...last,workbookReceipt:true}),record(last,{...answer,artifactId:'file'}),
      {...record(),ownerId:'other'},{...record(),projectId:'project'},{...record(),deletedAt:4}]){
      expect(brief(row)).toBeUndefined();
    }
    for(const patch of [{client:'Elsewhere'},{client:''},{archivedChat:true},{note:true},{folderId:'folder'},{workbooks:[{}]}]){
      const row=record();Object.assign(row.facts,patch);expect(brief(row)).toBeUndefined();
    }
  });
  it('rechecks stored text, archive status and active selection before opening',async()=>{
    const active={client:'Plant',clients:['Plant','Elsewhere'],several:true,archived:new Set<string>()};
    const open=()=>boardClient('chat','me','Plant',request,brief()!);
    vi.mocked(activeClientNow).mockResolvedValue(active);
    vi.mocked(getStudy).mockResolvedValue(record());
    expect(await open()).toBe('Plant');
    vi.mocked(getStudy).mockResolvedValueOnce(record({...last,text:'Press D'}));
    expect(await open()).toBeUndefined();
    for(const patch of [{client:'Elsewhere'},{personal:true},{archived:new Set(['plant'])}]){
      vi.mocked(activeClientNow).mockResolvedValueOnce({...active,...patch});
      expect(await open()).toBeUndefined();
    }
  });
});

describe('Revising a saved whiteboard',()=>{
  const words='Could you update the saved whiteboard on branch 1.1 of the Shift basics Lever Tree? Change Waste (kg) to Waste (g).';
  it('accepts an explicit edit without carrying chat history or trainer content',async()=>{
    const row=record(old);
    const source=chatBoardBrief(row,'me','Plant',words)!;
    expect(source.brief).toBeUndefined();
    expect(JSON.stringify(source)).not.toContain('Private');
    expect(homeDesignRequest(words)).toBe(true);
    expect(savedBoardRequest('On branch 1.1 of the Shift basics Lever Tree, revise the latest whiteboard.')).toEqual({title:'Shift basics',latest:true});
    vi.mocked(activeClientNow).mockResolvedValue({client:'Plant',clients:['Plant'],several:false,archived:new Set<string>()});
    vi.mocked(getStudy).mockResolvedValueOnce(row);
    expect(await boardClient('chat','me','Plant',words,source)).toBe('Plant');
    for(const patch of [{updatedAt:row.updatedAt+10},{ownerId:'someone'},{projectId:'private'},{closedAt:2}]){
      vi.mocked(getStudy).mockResolvedValueOnce({...row,...patch});
      expect(await boardClient('chat','me','Plant',words,source)).toBeUndefined();
    }
  });
  it('keeps advice and external actions outside the revision path',()=>{
    for(const text of ['What would you change on the saved whiteboard?', 'Do not revise the saved whiteboard',
      'Revise the saved whiteboard using the uploaded photo','Email the saved whiteboard','Edit the saved whiteboard for another customer'])
      expect(savedBoardRequest(text),text).toBeUndefined();
  });
});

describe('Follow-up edits to a prior whiteboard',()=>{
  it('asks what to change for a bare edit',()=>{
    for(const text of ['Change that board','Luna, could you please update this white board?',
      'Edit the same white-board please.', 'Make some changes to the board we just saved.']){
      expect(boardFollowUp(text),text).toBe(true);
      expect(needsBoardDetail(text),text).toBe(true);
    }
  });
  it('keeps a specific correction separate from a new creation brief',()=>{
    for(const text of ['Change that board to show cases','Add a Downtime (min) column to that board.',
      'Could you put a rejects column on the same whiteboard?','On that board, swap Mixing and Packing.',
      'On the same board, would you replace Waste with Scrap?',
      'Make the board we just saved simpler','Make that whiteboard simpler','On this white‑board, please remove Waste.']){
      expect(boardFollowUp(text),text).toBe(true);
      expect(needsBoardDetail(text),text).toBe(false);
      expect(continuedBoardRequest(text),text).toBe(false);
    }
  });
  it('keeps other commands, advice, and sensitive contexts outside the follow-up',()=>{
    expect(continuedBoardRequest('Make that whiteboard simpler and save it')).toBe(false);
    for(const text of ['Change it','Draw a whiteboard','Make that a whiteboard','Make that whiteboard from scratch',
      'Add a step for that board','Change that board on branch 1.1', 'Change the Lever Tree for that board',
      'Update that board from the attached file','Change that board using the photo','Change that board for another customer',
      'Change that board using a private note','Change that board. Off-the-record only.', 'Do not edit that board.',
      'What would you change on that board?', 'On that board, what should we change?', 'Could you suggest changes to that board?',
      'Save that board','Approve that board','On that board, apply the changes','Update that board and email it',
      'Change that board then save it','Make that whiteboard simpler and save it','Move that board to another workspace',
      'Remove that board','Change that board meeting to Friday','Change that board of directors']){
      expect(boardFollowUp(text),text).toBe(false);
      expect(needsBoardDetail(text),text).toBe(false);
    }
  });
});
