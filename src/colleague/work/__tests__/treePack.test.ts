import {afterEach,beforeEach,describe,expect,it,vi} from 'vitest';
import {invokeColleague} from '../../colleagueAsk';
import * as tracker from '../tracker';
import {compose,type Choice,type WorkspaceDraft} from '../workspaceDraft';
import type {BoardRef} from '../boardReference';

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

async function session(opening:string|null='Shift control',plan:Partial<tracker.Plan>={}){
  const tree:tracker.Stream={id:'shift',owner_id:'owner',customer:'plant',title:'Shift control',revision:7,
    plan:{...tracker.emptyPlan(),kind:'tree',outcome:'Resolve issues before the next shift',
      conditions:[{id:'visible',text:'Stops are visible'},{id:'decision',text:'The line gets a decision'}],
      steps:[{id:'record',condition:'visible',what:'Record each stop on the board'}],
      note:'PRIVATE diagnosis',discussion:['PRIVATE discussion'],
      obstacles:[{id:'block',nodes:['decision'],reason:'PRIVATE blocker',events:[]}],
      materials:[{id:'previous',title:'Earlier edition',origin:{title:'Shift control',node:'purpose',revision:7,
        at:'2026-12-19',links:0,pages:[{page:0,node:'record',subject:'Record each stop on the board'}]},
        pages:[{heading:'Earlier board',body:'Record open stops.',question:'',answer:'PRIVATE trainer key'}]}],...plan}};
  const other={...tree,id:'dispatch',title:'Dispatch',plan:{...tree.plan,outcome:'OTHER TREE'}};
  const history:string[]=[];
  const rows=[other,tree],boardState={};
  const reference:{boardRef?:BoardRef}={};
  let current:WorkspaceDraft|undefined,choice:Choice|undefined;
  const persist=vi.fn(async(d:WorkspaceDraft)=>({...(d.base??{id:'doc',customer:d.customer,owner_id:d.owner,title:d.title}),plan:d.plan,revision:(d.base?.revision??0)+1}));
  const send=async(words:string,edition?:string)=>{
    const reply=await compose({owner:'owner',client:'Plant',rows,board:boardState,reference,current,history,persist,edition,
      choice,choose:next=>{choice=next;},preview:vi.fn(),replace:d=>{current=d;}},words,new AbortController().signal);
    if(reply)history.push('You · '+words,'Luna · '+reply);
    return reply;
  };
  if(opening){
    await send('Open the '+opening+' lever tree');
    expect(current?.base?.title).toBe(opening);
  }
  expect(ask).not.toHaveBeenCalled();
  return {tree,other,rows,boardState,reference,send,persist,history,choice:()=>choice,read:()=>current!};
}

describe('Draft materials from a saved Lever Tree outside the objective desk',()=>{
  beforeEach(()=>{
    ask.mockReset();
    vi.spyOn(tracker,'loadCollections').mockResolvedValue([]);
  });
  afterEach(()=>{vi.restoreAllMocks();});

  it('draws a standalone whiteboard, keeping labels on revision without requiring a tree',async()=>{
    const s=await session(null);
    const grid={lines:['Press 4','Press 5'],kpis:['Yield (%)','Tool changes']};
    const draft=(kpis:string[])=>respond({reply:'One row per press.',material:{title:'Press review',
      pages:[{heading:'Shift review',body:'Mark the gap.',board:{...grid,kpis}}]}});
    draft(grid.kpis);
    await s.send('Luna, I want to create a design for a whiteboard. Press 4 and Press 5. Yield (%) and Tool changes. Draw it out.');
    expect(s.read().plan.collection?.type).toBe('studio');
    expect(s.read().plan.materials?.[0].pages[0].board).toEqual(grid);
    expect(ask.mock.calls[0][0].turns[0].text).toContain('"board":{"lines"');
    draft(['Yield (%)']);
    await s.send('Leave just yield on there.');
    expect(ask.mock.calls[1][0].turns[0].text).toContain('Tool changes');
    expect(s.read().plan.materials?.[0].pages[0].board?.kpis).toEqual(['Yield (%)']);
    expect(s.persist).not.toHaveBeenCalled();
  });
  const boardAsk='Draw a whiteboard.',branchAsk='Draw a whiteboard for branch 1.1.';
  const clarify='Which lines and KPIs should go on the whiteboard?';
  const labels='Mixing and Packing. Output (units) and Waste (kg).';
  const grid={lines:['Mixing','Packing'],kpis:['Output (units)','Waste (kg)']};
  const draw=()=>respond({reply:'One row per line.',material:{title:'Line review',
    pages:[{heading:'Shift review',body:'Mark the gap.',board:grid}]}});
  it.each([boardAsk,branchAsk])('carries a plain answer back to “%s” and waits for approval',async brief=>{
    const branch=brief===branchAsk,s=await session(branch?'Shift control':null);
    const saved=structuredClone(s.tree.plan);
    s.history.push('You · Between us, PRIVATE concern','Luna · PRIVATE reply');
    respond({reply:clarify});
    expect(await s.send(brief)).toContain(clarify);
    expect(s.read()?.dirty).toBeFalsy();
    draw();
    await s.send(labels);
    expect(ask).toHaveBeenCalledTimes(2);
    const prompt=ask.mock.calls[1][0].turns[0].text;
    expect(prompt).toContain(brief);
    expect(prompt).toContain(labels);
    expect(JSON.stringify(ask.mock.calls)).not.toMatch(/PRIVATE|Dispatch|OTHER TREE/);
    const draft=s.read(),item=draft.plan.materials![0];
    expect(item.pages[0].board).toEqual(grid);
    if(branch){
      expect(sent(1)).toMatchObject({objective:s.tree.title,focus:'1.1'});
      expect(item.origin?.node).toBe('record');
      expect(draft.base).toBe(s.tree);
      expect(draft.plan).toEqual({...saved,materials:[item,...saved.materials!]});
    }else{
      expect(draft.base).toBeUndefined();
      expect(draft.plan.collection?.type).toBe('studio');
    }
    expect(s.tree.plan).toEqual(saved);
    expect(s.persist).not.toHaveBeenCalled();
    await s.send('Save it');
    expect(s.persist).toHaveBeenCalledTimes(1);
    expect(s.persist.mock.calls[0][0].plan).toEqual(draft.plan);
  });
  it('keeps line names when a second clarification asks only for KPIs',async()=>{
    const s=await session(null);
    respond({reply:clarify});
    await s.send(boardAsk);
    respond({reply:'Which KPIs should go on the whiteboard?'});
    await s.send('Mixing and Packing.');
    draw();
    await s.send('Output (units) and Waste (kg).');
    const prompt=ask.mock.calls[2][0].turns[0].text;
    for(const text of [boardAsk,'Mixing and Packing.','Output (units) and Waste (kg).'])expect(prompt).toContain(text);
    expect(s.read().plan.materials?.[0].pages[0].board).toEqual(grid);
    expect(s.persist).not.toHaveBeenCalled();
  });
  it('drops a pending board when another tree opens',async()=>{
    const s=await session();
    respond({reply:clarify});
    await s.send(branchAsk);
    expect(s.boardState).toHaveProperty('pendingBoard',expect.anything());
    await s.send('Open the Dispatch lever tree');
    expect(s.read().base).toBe(s.other);
    expect(s.boardState).not.toHaveProperty('pendingBoard',expect.anything());
    expect(ask).toHaveBeenCalledTimes(1);
    expect(s.persist).not.toHaveBeenCalled();
  });
  it('drops a pending board when the conversation moves to a tree review',async()=>{
    const s=await session(null);
    respond({reply:clarify});
    expect(await s.send(boardAsk)).toContain(clarify);
    expect(await s.send('What do you think of the Shift control lever tree?')).toBeUndefined();
    s.history.push(...review); // The normal chat path answered the review.
    expect(await s.send(labels)).toBeUndefined();
    expect(s.read()).toBeUndefined();
    expect(ask).toHaveBeenCalledTimes(1);
    expect(s.persist).not.toHaveBeenCalled();
  });
  it('stops before sending labels if the original branch changed on refresh',async()=>{
    const s=await session();
    respond({reply:clarify});
    await s.send(branchAsk);
    s.rows[1]={...s.tree,revision:s.tree.revision+1};
    expect(await s.send(labels)).toMatch(/changed|reopen|refresh/i);
    expect(ask).toHaveBeenCalledTimes(1);
    expect(s.persist).not.toHaveBeenCalled();
  });

  it('does not accept a paragraph as a requested whiteboard',async()=>{
    const s=await session();
    respond({reply:'Done',material:{title:'Press review',pages:[{heading:'Press board',body:'Draw a grid.'}]}});
    expect(await s.send('Sketch a whiteboard for branch 1.1 with good units on Press 5')).toMatch(/no line-by-KPI grid/);
    expect(s.read().dirty).toBe(false);
    expect(s.persist).not.toHaveBeenCalled();
  });

  it('keeps the branch whiteboard and blocks saving when a revision returns only a paragraph',async()=>{
    const s=await session();
    draw();
    await s.send(branchAsk+' '+labels);
    expect(s.read().plan.materials?.[0]).toMatchObject({origin:{node:'record'},pages:[{board:grid}]});
    const original=structuredClone(s.read().plan.materials);
    const edit='Add Downtime (min) to that board. Keep both lines and the existing measures.';
    respond({reply:'Added downtime.',material:{title:'Line review',
      pages:[{heading:'Shift review',body:'Record downtime in minutes for each line.'}]}});
    expect(await s.send(edit)).toMatch(/no line-by-KPI grid|Keep earlier draft/i);
    expect(sent(1)).toMatchObject({focus:'1.1',question:edit,prior:[{board:grid}]});
    expect(s.read().plan.materials).toEqual(original);
    expect(s.read().revisionBlocked).toBe(true);
    await s.send('Save it');
    expect(s.persist).not.toHaveBeenCalled();
  });

  const savedEdit='Revise the saved whiteboard on branch 1.1 of the Shift control Lever Tree. Change Mixing to Blending and Waste (kg) to Waste (g).';
  const issuingStep='Record each stop on the board';
  const savedBoard=():NonNullable<tracker.Plan['materials']>[number]=>({
    id:'shift-board',title:'Line review',
    origin:{title:'Shift control / 1.1',node:'record',subject:issuingStep,at:'2026-12-19',revision:7,links:0},
    pages:[{heading:'Shift review',body:'Mark the gap.',question:'',answer:'PRIVATE trainer key',board:structuredClone(grid)}]
  });
  const savedBoardSession=()=>session(null,{materials:[
    {id:'unrelated',title:'PRIVATE escalation log',origin:{title:'Shift control / 2',node:'decision',
      subject:'The line gets a decision',at:'2026-12-19',revision:7,links:0},
      pages:[{heading:'PRIVATE handover',body:'PRIVATE escalation instructions',question:'',answer:''}]},
    savedBoard()
  ]});
  it('previews a direct revision of the named branch’s saved whiteboard without opening a card first',async()=>{
    const s=await savedBoardSession();
    const originals=structuredClone(s.rows);
    const revised={lines:['Blending','Packing'],kpis:['Output (units)','Waste (g)']};
    respond({reply:'Revised the line and unit.',material:{title:'Line review',
      pages:[{heading:'Shift review',body:'Mark the gap.',board:revised}]}});
    await s.send(savedEdit);
    expect(ask).toHaveBeenCalledTimes(1);
    expect(sent(0)).toMatchObject({objective:s.tree.title,focus:'1.1',question:savedEdit,
      prior:[{heading:'Shift review',body:'Mark the gap.',board:grid}]});
    const draft=s.read();
    expect(draft).toMatchObject({dirty:true,materialDraft:true,base:s.tree});
    const [preview,...earlier]=draft.plan.materials!;
    expect(preview).toMatchObject({origin:{node:'record',subject:issuingStep,revision:8},pages:[{board:revised}]});
    expect(earlier).toEqual(s.tree.plan.materials);
    expect(s.rows).toEqual(originals);
    expect(s.persist).not.toHaveBeenCalled();
  });

  it('asks only what to change, then edits the confirmed edition without resending the past discussion',async()=>{
    const s=await savedBoardSession();
    const updated={lines:['Blending','Packing'],kpis:['Output (units)','Waste (g)']};
    const result={reply:'Draft',material:{title:'Revised pack',pages:[{heading:'Shift',body:'Read across',board:updated}]}};
    respond(result);
    await s.send(savedEdit);
    await s.send('Save it');
    s.rows[1]=s.read().base!;
    expect(await s.send('Change that board')).toMatch(/Revised pack.*1\.1.*revision 8/);
    expect(ask).toHaveBeenCalledTimes(1);
    respond(result);
    const detail='Add a waiting time column in minutes';
    await s.send(detail);
    expect(sent(1)).toMatchObject({question:detail,focus:'1.1',discussion:[],prior:[{board:updated}]});
    expect(s.persist).toHaveBeenCalledTimes(1);
    expect(s.read().dirty).toBe(true);
  });

  it('never guesses from saved boards on a tree without a confirmed reference',async()=>{
    const s=await savedBoardSession();
    expect(await s.send('Change that board')).toMatch(/Which saved whiteboard/);
    expect(ask).not.toHaveBeenCalled();
    expect(s.persist).not.toHaveBeenCalled();
  });

  const boardReview='What do you think of that board? Is it good enough for the morning meeting? What would you change?';
  const advice='Mixing and Packing show output and waste. Add a Downtime (min) column so the chair can ask which stop needs action.';
  async function reviewSession(){
    const s=await savedBoardSession();
    await s.send('Open the Shift control lever tree');
    s.reference.boardRef={tree:s.tree.id,revision:s.tree.revision,node:'record',material:'shift-board'};
    s.history.push('You · PRIVATE earlier concern','Luna · PRIVATE unrelated advice');
    return s;
  }

  it('reviews the actual morning board without edits and drafts only after a follow-up request',async()=>{
    const s=await reviewSession();
    const originals=structuredClone(s.rows),open=structuredClone(s.read());
    respond({reply:advice,edits:[{op:'add',at:'1',text:'PRIVATE unsolicited tree edit'}],
      material:{title:'PRIVATE unsolicited board',pages:[{heading:'Unrequested',body:'PRIVATE text',board:grid}]}});
    const reviewReply=await s.send(boardReview);
    expect(reviewReply).toContain(advice);
    expect(reviewReply).not.toMatch(/PRIVATE|unsolicited/);
    expect(ask).toHaveBeenCalledTimes(1);
    expect(sent(0)).toMatchObject({question:boardReview,prior:[{board:grid}]});
    expect(s.read()).toEqual(open);
    expect(s.rows).toEqual(originals);
    expect(s.persist).not.toHaveBeenCalled();

    const revised={...grid,kpis:[...grid.kpis,'Downtime (min)']};
    respond({reply:'I added the downtime column.',material:{title:'Line review',
      pages:[{heading:'Shift review',body:'Ask which stop needs action.',board:revised}]}});
    await s.send('Make those changes');
    expect(ask).toHaveBeenCalledTimes(2);
    const next=sent(1);
    expect(next).toMatchObject({objective:s.tree.title,focus:'1.1',prior:[{board:grid}]});
    expect(JSON.stringify(next)).toContain(advice);
    expect(s.read()).toMatchObject({base:s.tree,dirty:true,materialDraft:true});
    const [draft,...earlier]=s.read().plan.materials!;
    expect(draft).toMatchObject({origin:{node:'record',subject:issuingStep,revision:8},pages:[{board:revised}]});
    expect(earlier).toEqual(s.tree.plan.materials);
    expect(s.read().plan.steps).toEqual(s.tree.plan.steps);
    expect(s.rows).toEqual(originals);
    expect(s.persist).not.toHaveBeenCalled();
  });

  const pressGrid={lines:['Press A','Press B','Press C','Press D','Press E','Press F'],
    kpis:['Output (parts)','Scrap (kg)','Downtime (min)','Changeover (min)','Yield (%)','Energy (kWh)']};
  const busyBoard='Is that board too busy for the morning meeting?';
  const pressAdvice='Keep all six measures. Put Downtime (min) first so the team can spot a stopped press before discussing output.';
  async function pressSession(){
    const s=await reviewSession();
    const material=s.tree.plan.materials![1];
    material.title='Press shop';
    material.pages[0].board=structuredClone(pressGrid);
    return s;
  }
  it('shows a full press shop board reorder before drafting exactly that change locally',async()=>{
    const s=await pressSession();
    const originals=structuredClone(s.rows),open=structuredClone(s.read());
    const proposed=['Downtime (min)','Output (parts)','Scrap (kg)','Changeover (min)','Yield (%)','Energy (kWh)'];
    respond({reply:pressAdvice,order:[3,1,2,4,5,6]});
    const reply=await s.send(busyBoard);
    expect(sent(0)).toMatchObject({question:busyBoard,prior:[{board:pressGrid}]});
    expect(reply).toContain(pressAdvice);
    let position=reply!.indexOf(pressAdvice)+pressAdvice.length;
    for(const label of proposed){
      const at=reply!.indexOf(label,position);
      expect(at,label).toBeGreaterThanOrEqual(position);
      position=at+label.length;
    }
    expect(s.read()).toEqual(open);
    expect(s.rows).toEqual(originals);
    expect(s.persist).not.toHaveBeenCalled();

    await s.send('Make those changes');
    expect(ask).toHaveBeenCalledTimes(1);
    expect(s.read()).toMatchObject({dirty:true,materialDraft:true,base:s.tree});
    const [draft,...earlier]=s.read().plan.materials!;
    expect(draft).toMatchObject({title:'Press shop',origin:{node:'record',subject:issuingStep,revision:8},
      pages:[{board:{lines:pressGrid.lines,kpis:proposed}}]});
    expect(draft.id).not.toBe('shift-board');
    expect(earlier).toEqual(s.tree.plan.materials);
    expect(s.read().plan).toEqual({...s.tree.plan,materials:[draft,...earlier]});
    expect(s.rows).toEqual(originals);
    expect(s.persist).not.toHaveBeenCalled();
  });

  it('reconsiders the morning board after a correction and drafts only the revised order',async()=>{
    const s=await pressSession();
    const kpis=['Scrap (kg)','Good parts (pcs)','Downtime (min)','Plan (pcs)','Yield (%)','Energy (kWh)'];
    const original={lines:pressGrid.lines,kpis};
    s.tree.plan.materials![1].pages[0].board=structuredClone(original);
    const originals=structuredClone(s.rows),open=structuredClone(s.read());
    const first='Put Good parts (pcs) beside Plan (pcs) so the chair can compare them.';
    respond({reply:first,order:[3,1,2,4,5,6]});
    const reviewText=await s.send(busyBoard);
    expect(reviewText).toContain(first);
    expect(sent(0)).toMatchObject({question:busyBoard,prior:[{board:original}]});

    const correction='Plan covers the whole day but good parts cover just this shift. Would you still put those together?';
    const revised='No. Put Plan (pcs) first as daily context. Keep Good parts (pcs) with the shift measures to avoid a misleading comparison.';
    respond({reply:revised,order:[4,3,1,2,5,6]});
    expect(await s.send(correction)).toContain(revised);
    expect(sent(1)).toEqual({question:correction,prior:[{board:original}],
      discussion:['You · '+busyBoard,'Luna · '+reviewText]});
    expect(s.read()).toEqual(open);
    expect(s.persist).not.toHaveBeenCalled();

    await s.send('Make those changes');
    expect(ask).toHaveBeenCalledTimes(2);
    expect(s.read()).toMatchObject({base:s.tree,dirty:true,materialDraft:true});
    const [draft,...earlier]=s.read().plan.materials!;
    expect(draft.pages[0].board).toEqual({lines:pressGrid.lines,
      kpis:['Plan (pcs)','Downtime (min)','Scrap (kg)','Good parts (pcs)','Yield (%)','Energy (kWh)']});
    expect(earlier).toEqual(s.tree.plan.materials);
    expect(s.rows).toEqual(originals);
    expect(s.persist).not.toHaveBeenCalled();
  });

  it.each([
    {reason:'missing',order:undefined},{reason:'duplicate',order:[3,1,2,4,5,5]},{reason:'short',order:[3,1,2,4,5]},
    {reason:'out of range',order:[3,1,2,4,5,7]},{reason:'non-numeric',order:['3',1,2,4,5,6]},
    {reason:'unchanged',order:[1,2,3,4,5,6]}
  ])('keeps a full press shop board intact when the proposed order is $reason',async({order})=>{
    const s=await pressSession();
    const originals=structuredClone(s.rows),open=structuredClone(s.read());
    respond({reply:pressAdvice,order});
    await s.send(busyBoard);
    expect(sent(0)).toMatchObject({question:busyBoard,prior:[{board:pressGrid}]});
    expect(await s.send('Make those changes')).toBeTruthy();
    expect(ask).toHaveBeenCalledTimes(1);
    expect(s.read()).toEqual(open);
    expect(s.rows).toEqual(originals);
    expect(s.persist).not.toHaveBeenCalled();
  });

  it('keeps smaller grids intact when asked to retain measures',async()=>{
    const s=await reviewSession();
    respond({reply:'Compare waste before output.',order:[2,1]});
    await s.send('That board feels too busy. How would you simplify it without losing any measures?');
    expect(ask.mock.calls[0][0].turns[0].text).toContain('original 1-based KPI position');
    await s.send('Show me that version');
    expect(ask).toHaveBeenCalledTimes(1);
    expect(s.read().plan.materials?.[0].pages[0].board?.kpis).toEqual([...grid.kpis].reverse());
    expect(s.persist).not.toHaveBeenCalled();
  });

  it('rejects a reordered recommendation if even one unit has changed since review',async()=>{
    const s=await pressSession();
    respond({reply:pressAdvice,order:[3,1,2,4,5,6]});
    await s.send(busyBoard);
    s.tree.plan.materials![1].pages[0].board!.kpis[1]='Scrap (g)';
    expect(await s.send('Make those changes')).toContain('review that board again');
    expect(ask).toHaveBeenCalledTimes(1);
    expect(s.read().dirty).toBe(false);
    expect(s.persist).not.toHaveBeenCalled();
  });

  it('never uses a truncated answer or a substituted recommendation as drafting context',async()=>{
    const s=await reviewSession();
    ask.mockResolvedValueOnce({ok:true,reply:'{"reply":"Add a stop column.",'});
    expect(await s.send(boardReview)).toContain('couldn’t review');
    expect(await s.send('Make those changes')).toContain('review that board again');
    respond({reply:advice});
    await s.send(boardReview);
    s.history[s.history.length-1]='Luna · OTHER TREE reaction';
    expect(await s.send('Show me that version')).toContain('review that board again');
    expect(ask).toHaveBeenCalledTimes(2);
    expect(s.persist).not.toHaveBeenCalled();
  });

  it('drops a late reply when the user moves away from the reviewed board',async()=>{
    const s=await reviewSession();
    ask.mockImplementationOnce(async()=>{
      s.reference.boardRef=undefined;
      return {ok:true as const,reply:JSON.stringify({reply:advice})};
    });
    expect(await s.send(boardReview)).not.toContain(advice);
    expect(s.read().dirty).toBe(false);
    expect(s.persist).not.toHaveBeenCalled();
  });

  it('rechecks the reviewed board before drafting a follow-up',async()=>{
    const s=await reviewSession();
    respond({reply:advice});
    expect(await s.send(boardReview)).toContain(advice);
    s.rows[1]={...s.tree,revision:s.tree.revision+1};
    expect(await s.send('Make those changes')).toMatch(/board|changed|refresh|reopen/i);
    expect(ask).toHaveBeenCalledTimes(1);
    expect(s.read().dirty).toBe(false);
    expect(s.persist).not.toHaveBeenCalled();
  });

  it.each(['missing reference','newer tree','missing board','changed branch'])(
    'asks for clarification before reviewing a saved board with a %s',async reason=>{
      const s=await reviewSession();
      if(reason==='missing reference')s.reference.boardRef=undefined;
      if(reason==='newer tree')s.rows[1]={...s.tree,revision:s.tree.revision+1};
      if(reason==='missing board')s.tree.plan.materials=[];
      if(reason==='changed branch')s.tree.plan.steps![0].what='Record the downtime reason';
      const originals=structuredClone(s.rows);
      expect(await s.send(boardReview)).toMatch(/board|changed|refresh|reopen/i);
      expect(ask).not.toHaveBeenCalled();
      expect(s.persist).not.toHaveBeenCalled();
      expect(s.read().dirty).toBe(false);
      expect(s.rows).toEqual(originals);
    });

  async function chooseSavedBoard(olderTitle:string){
    const s=await savedBoardSession();
    const older=savedBoard();
    older.id='older-board';
    older.title=olderTitle;
    older.origin={...older.origin!,revision:5};
    older.pages[0].body='Review each line before handover.';
    const newer=s.tree.plan.materials![1].pages[0];
    newer.body='PRIVATE newer board';
    newer.board={lines:['Filling'],kpis:['Downtime (min)']};
    s.tree.plan.materials!.push(older);
    const originals=structuredClone(s.rows);
    expect(await s.send(savedEdit)).toBeTruthy();
    expect(s.choice()).toEqual({kind:'whiteboard',ids:[s.tree.id],edit:{
      board:true,request:savedEdit,versions:{[s.tree.id]:s.tree.revision}
    }});
    expect(ask).not.toHaveBeenCalled();
    expect(s.persist).not.toHaveBeenCalled();
    expect(s.rows).toEqual(originals);
    return {s,older,originals};
  }

  it.each(['Handover review','Line review'])('uses only the chosen older board titled “%s”',async title=>{
    const {s,older,originals}=await chooseSavedBoard(title);
    const ambiguous=title==='Line review';
    if(ambiguous){
      const offered=s.choice();
      expect(await s.send(title)).toBeTruthy();
      expect(s.choice()).toEqual(offered);
      expect(ask).not.toHaveBeenCalled();
      expect(s.persist).not.toHaveBeenCalled();
    }
    const revised={lines:['Blending','Packing'],kpis:['Output (units)','Waste (g)']};
    respond({reply:'Updated the line and unit.',material:{title,
      pages:[{heading:'Shift review',body:older.pages[0].body,board:revised}]}});
    await s.send(ambiguous?title+' · Revision 5':title);
    expect(s.choice()).toBeUndefined();
    expect(ask).toHaveBeenCalledTimes(1);
    expect(sent(0)).toMatchObject({objective:s.tree.title,focus:'1.1',question:savedEdit,discussion:[],
      prior:[{body:older.pages[0].body,board:grid}]});
    expect(s.read()).toMatchObject({base:s.tree,dirty:true,materialDraft:true});
    const [draft,...previous]=s.read().plan.materials!;
    expect(draft).toMatchObject({origin:{node:'record',subject:issuingStep,revision:8},pages:[{board:revised}]});
    expect(previous).toEqual(s.tree.plan.materials);
    expect(s.rows).toEqual(originals);
    expect(s.persist).not.toHaveBeenCalled();
  });

  it('stops if the tree changed while choosing a saved board',async()=>{
    const {s,older}=await chooseSavedBoard('Handover review');
    s.rows[1]={...s.tree,revision:s.tree.revision+1};
    expect(await s.send(older.title)).toMatch(/changed|reopen|refresh/i);
    expect(ask).not.toHaveBeenCalled();
    expect(s.read()?.dirty).toBeFalsy();
    expect(s.persist).not.toHaveBeenCalled();
  });

  it('cancels a saved board choice without sending pages or writing',async()=>{
    const {s,originals}=await chooseSavedBoard('Handover review');
    expect(await s.send('Cancel')).toMatch(/cancel/i);
    expect(s.choice()).toBeUndefined();
    expect(ask).not.toHaveBeenCalled();
    expect(s.read()?.dirty).toBeFalsy();
    expect(s.persist).not.toHaveBeenCalled();
    expect(s.rows).toEqual(originals);
  });

  it('takes the latest revision only on request and only within the same board',async()=>{
    const s=await savedBoardSession();
    const earlier=savedBoard();
    earlier.id='old-board';
    earlier.origin={...earlier.origin!,revision:5};
    earlier.pages[0].body='PRIVATE obsolete page';
    s.tree.plan.materials!.push(earlier);
    await s.send(savedEdit);
    expect(ask).not.toHaveBeenCalled();
    await s.send('Cancel');
    respond({reply:'Revised',material:{title:'Line review',
      pages:[{heading:'Shift review',body:'Mark the gap.',board:grid}]}});
    await s.send(savedEdit.replace('saved whiteboard','latest saved whiteboard'));
    expect(sent(0)).toMatchObject({focus:'1.1',prior:[{body:'Mark the gap.',board:grid}],discussion:[]});
    expect(s.read().plan.materials?.slice(1)).toEqual(s.tree.plan.materials);
    expect(s.persist).not.toHaveBeenCalled();
  });

  it.each(['changed step','two boards','multipage pack','unknown tree','corrected branch','wrong tier'])(
    'does not send or save a direct whiteboard revision (%s)',async reason=>{
      const s=await savedBoardSession();
      const materials=s.tree.plan.materials!;
      if(reason==='changed step')s.tree.plan.steps=[{id:'record',condition:'visible',what:'Inspect the oven'}];
      if(reason==='two boards'){
        const second=savedBoard();
        second.pages[0].board={lines:['Packing'],kpis:['Waste (kg)']};
        materials.push({...second,id:'waste-board',title:'Waste review'});
      }
      if(reason==='multipage pack')materials[1].pages.push({...materials[0].pages[0]});
      if(reason==='wrong tier')materials[1].title='Tier 1 shift review';
      const words=reason==='wrong tier'?savedEdit.replace('saved whiteboard','saved Tier 2 whiteboard'):
        reason==='corrected branch'?savedEdit+' Actually use branch 1.2: add Downtime (min).':
        reason==='unknown tree'?savedEdit.replace('Shift control','Northern Shift control'):savedEdit;
      const originals=structuredClone(s.rows);
      expect(await s.send(words)).toBeTruthy();
      expect(ask).not.toHaveBeenCalled();
      expect(s.persist).not.toHaveBeenCalled();
      expect(s.read()?.dirty).toBeFalsy();
      expect(s.rows).toEqual(originals);
    });

  const study='Make me a line study for branch 1.1';
  const split='Add a location column and split bread and dough in kg';
  const grams='Actually, use grams for both';
  const subject='Weigh the waste at source';
  const initial=['Run ID','Waste (kg)'];
  const separate=(unit:string)=>['Run ID','Location','Bread ('+unit+')','Dough ('+unit+')'];
  const sheet=(columns:string[])=>({heading:'Waste by run',body:'Weigh each collection once.',columns});
  const draftStudy=(columns:string[])=>respond({reply:'Use one row per collection.',
    material:{title:'Line study',pages:[sheet(columns)]}});
  const bakery=(opening:string|null='Shift control')=>session(opening,{
    outcome:'Reduce bakery waste',conditions:[{id:'loss',text:'Loss is visible by run'},{id:'trial',text:'Check the trial'}],
    steps:[{id:'weigh',condition:'loss',what:subject}],obstacles:[{id:'hold',nodes:['weigh'],reason:'PRIVATE reason',events:[]}],
    materials:[{id:'prior-study',title:'Previous study',origin:{title:'Shift control / 1.1',node:'weigh',subject,
      at:'2026-12-19',revision:7,links:0},pages:[{...sheet(initial),question:'',answer:'PRIVATE trainer key'}]}]
  });

  it('keeps both corrections on the original study step and saves one revised edition',async()=>{
    const s=await bakery();
    const saved=structuredClone(s.tree.plan);
    s.history.push('You · Between us, PRIVATE context','Luna · PRIVATE comment');
    draftStudy(initial);
    await s.send(study);
    const first=sent(0);
    expect(first).toMatchObject({objective:s.tree.title,focus:'1.1',question:study,findings:[]});
    expect(first.prior).toBeUndefined();
    expect(first.nodes).toContainEqual(expect.objectContaining({at:'1.1',text:subject}));
    const origin={node:'weigh',subject,revision:8};
    expect(s.read().plan.materials?.[0].origin).toMatchObject(origin);

    draftStudy(separate('kg'));
    await s.send(split);
    expect(sent(1)).toMatchObject({focus:'1.1',question:split,prior:[sheet(initial)]});
    expect(s.read().plan.materials?.[0].origin).toMatchObject(origin);
    draftStudy(separate('g'));
    await s.send(grams);
    expect(sent(2)).toMatchObject({focus:'1.1',question:grams,prior:[sheet(separate('kg'))]});
    expect(s.read()).toMatchObject({dirty:true,materialDraft:true,mapPages:false,base:s.tree});
    const latest=s.read().plan.materials![0];
    expect(latest).toMatchObject({origin,pages:[sheet(separate('g'))]});
    expect(s.tree.plan).toEqual(saved);
    expect(s.persist).not.toHaveBeenCalled();
    await s.send('Save it in Documents');
    expect(s.persist).toHaveBeenCalledTimes(1);
    expect(s.persist.mock.calls[0][0].base).toBe(s.tree);
    expect(s.persist.mock.calls[0][0].plan).toEqual({...saved,materials:[latest,...saved.materials!]});
  });

  it.each(['Make me a line study','Make me a line study for branch 9.9','Make me a line study for branch 1.1 and branch 2'])(
    'asks for a single existing branch before sending “%s”',async words=>{
      const s=await bakery();
      const before=structuredClone(s.read());
      expect(await s.send(words)).toMatch(/branch|step|condition/i);
      expect(ask).not.toHaveBeenCalled();
      expect(s.read()).toEqual(before);
      expect(s.persist).not.toHaveBeenCalled();
    });

  it('does not infer the tree from a shared branch number',async()=>{
    const s=await bakery(null);
    expect(await s.send(study)).toMatch(/tree/i);
    expect(ask).not.toHaveBeenCalled();
    expect(s.read()).toBeUndefined();
    expect(s.persist).not.toHaveBeenCalled();
  });

  it('uses a saved study only with consent and keeps its issuing step on revision',async()=>{
    const s=await bakery();
    const revise='Revise the line study to record waste by location';
    await s.send(revise);
    expect(ask).not.toHaveBeenCalled();
    draftStudy(['Run ID','Location','Waste (kg)']);
    await s.send(revise,'prior-study');
    expect(sent(0)).toMatchObject({focus:'1.1',question:revise,prior:[sheet(initial)]});
    expect(s.read().plan.materials?.[0].origin).toMatchObject({node:'weigh',subject});
    expect(s.read().plan.materials?.[1]).toEqual(s.tree.plan.materials?.[0]);
    expect(s.persist).not.toHaveBeenCalled();
  });

  it('refuses a saved study whose issuing step has changed',async()=>{
    const s=await bakery();
    s.tree.plan.steps![0].what='Check the oven temperature';
    expect(await s.send('Revise the line study to add a location column','prior-study')).toMatch(/branch|step/i);
    expect(ask).not.toHaveBeenCalled();
    expect(s.read().dirty).toBe(false);
    expect(s.persist).not.toHaveBeenCalled();
  });

  it('keeps a request to conduct a study as a proposed step',async()=>{
    const s=await bakery();
    respond({reply:'Proposed step.',edits:[{op:'add',at:'1',text:'Conduct a line study'}]});
    await s.send('Add a step to conduct a line study under condition 1');
    expect(ask.mock.calls[0][0].workspace).toBe('tree');
    expect(s.read().plan.steps?.[1]).toMatchObject({condition:'loss',what:'Conduct a line study'});
    expect(s.read().plan.materials).toEqual(s.tree.plan.materials);
    expect(s.persist).not.toHaveBeenCalled();
  });

  it('does not move an unsaved study to a different branch',async()=>{
    const s=await bakery();
    draftStudy(initial);
    await s.send(study);
    const before=structuredClone(s.read().plan);
    await s.send('Make me a line study for branch 2');
    expect(ask).toHaveBeenCalledTimes(1);
    expect(s.read().plan).toEqual(before);
    expect(s.persist).not.toHaveBeenCalled();
  });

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

  it('patches a single returned log in place and saves both pages with their original branches',async()=>{
    const s=await session();
    respond(pack([board,log]));
    await s.send(request);
    const prior=structuredClone(s.read().plan.materials![0]);
    const revised={...log,columns:[...log.columns,'Reply deadline']};
    respond(pack([revised]));
    await s.send(correction);
    expect(sent(1).prior).toMatchObject([board,log]);
    const draft=s.read().plan.materials![0];
    expect(draft.pages).toEqual([prior.pages[0],{...prior.pages[1],columns:revised.columns}]);
    expect(draft.origin?.pages).toEqual(prior.origin?.pages);
    expect(s.persist).not.toHaveBeenCalled();
    await s.send('Save it');
    expect(s.persist).toHaveBeenCalledTimes(1);
    expect(s.persist.mock.calls[0][0].plan.materials).toEqual([draft,...s.tree.plan.materials!]);
  });

  it('requires a separate choice and save when a shorter reply has an unfamiliar heading',async()=>{
    const s=await session();
    respond(pack([board,log]));
    await s.send(request);
    const shorter={...log,heading:'Duty manager decisions',columns:[...log.columns,'Reply deadline']};
    respond(pack([shorter]));
    await s.send(correction);
    await s.send('Save it');
    expect(s.persist).not.toHaveBeenCalled();
    await s.send('Keep only the revised pages');
    expect(ask).toHaveBeenCalledTimes(2);
    expect(s.persist).not.toHaveBeenCalled();
    await s.send('Save it');
    expect(s.persist).toHaveBeenCalledTimes(1);
    const [saved,...older]=s.persist.mock.calls[0][0].plan.materials!;
    expect(saved.pages).toMatchObject([{heading:shorter.heading,columns:shorter.columns}]);
    expect(saved.origin?.pages).toMatchObject([{page:0,node:'decision'}]);
    expect(older).toEqual(s.tree.plan.materials);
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
