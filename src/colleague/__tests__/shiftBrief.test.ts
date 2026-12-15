// @vitest-environment jsdom
import {beforeEach,expect,it,vi} from 'vitest';
import type {StandingArtifact} from '../htmlArtifacts';
import {dashboardWorkHref} from '../dashboardNavigation';
import {shiftBriefs} from '../work/shiftBrief';
import {dayContext,reviewAnswer} from '../work/briefing';

const state=vi.hoisted(()=>({client:'Sample Metals',boards:[] as StandingArtifact[],checked:[] as string[]}));
vi.mock('../../lib/activeClient',()=>({activeClientNow:async()=>({client:state.client})}));
vi.mock('../htmlArtifacts',()=>({standingArtifacts:async()=>state.boards}));
vi.mock('../dashboardTracking',()=>({checkedReviewEdition:async(_ctx:unknown,fresh:StandingArtifact)=>{
  state.checked.push(fresh.id);
  if(fresh.id==='revoked')throw Error('Source unavailable');
  return {fresh};
}}));
vi.mock('../decisionEvidence',()=>({floorEvidence:async()=>undefined,reviewComparison:()=>({})}));

function board(id:string,minutes:string,client='Sample Metals',at=1){
  return {id,title:'Stamping '+id,client,conversationId:'record-'+id,updatedAt:at,recipe:{client,queries:[]},
    html:'<section data-operations-review><div class="slide-body"><p><strong>450 of 500 pieces produced (90% of plan).</strong></p><details><table><tbody><tr><td>Press 4</td><td>450</td><td>500</td><td>-50</td><td>'+minutes+'</td></tr></tbody></table></details></div></section>'
  } as unknown as StandingArtifact;
}
const files=()=>state.boards.map(a=>({href:dashboardWorkHref(a),at:a.updatedAt,kind:'Dashboard',name:a.title}));
beforeEach(()=>{state.client='Sample Metals';state.checked=[];state.boards=[];});

it('keeps independent production periods separate and asks for coverage when events are missing',async()=>{
  state.boards=[board('old','25'),board('new','No event recorded',state.client,2)];
  const [recent,old]=await shiftBriefs('owner',state.client,files());
  expect(recent.facts.check).toContain('missing events');
  expect(old.facts.check).toContain('25 recorded stop minutes');
  expect(reviewAnswer('what changed',recent)).toContain('couldn’t verify a comparable approved copy');
  expect(reviewAnswer('what changed in scrap',recent)).toBeUndefined();
  const prompt=dayContext(state.client,null,files(),[],recent);
  expect(prompt).toContain('450 of 500');
  expect(prompt).not.toMatch(/25 recorded|record-new|<table|900 of/);
});
it('drops other customers, hidden, malformed, filtered and inaccessible reviews',async()=>{
  state.boards=[board('revoked','15'),board('wrong','10','Other'),{...board('filtered','20'),viewState:{line:'Press 4'}},
    board('broken','unknown'),board('hidden','25')];
  expect(await shiftBriefs('owner',state.client,files().slice(0,-1))).toEqual([]);
  expect(state.checked).toEqual(['revoked']);
});
it('returns nothing after the active customer changes',async()=>{
  state.boards=[board('current','15')];
  state.client='Other';
  expect(await shiftBriefs('owner','Sample Metals',files())).toEqual([]);
});
