import {describe,it,expect,vi} from 'vitest';
import {compose,currentVersion,saveDraft,type WorkspaceDraft} from '../workspaceDraft';
import {combineLinked,linkedTreeRequest} from '../linkedTree';
import {emptyPlan,loadWork,loadCollections,saveWork,type Stream} from '../tracker';
import {invokeColleague} from '../../colleagueAsk';

vi.mock('../../colleagueAsk',()=>({invokeColleague:vi.fn()}));
vi.mock('../../../lib/activeClient',()=>({activeClientNow:async()=>({client:'Plant'})}));
vi.mock('../tracker',async original=>({...await original<typeof import('../tracker')>(),loadWork:vi.fn(),loadCollections:vi.fn(),saveWork:vi.fn()}));

const request="Please review the Lever Tree ope\u2060\u2060\u2060rational control tier system. My\u2060 objective is to formalize the t\u2060ier meeting structure; you will \u2060note that the Engineering meetin\u2060\u2060g maintains its own Lever Tree, \u2060and Tier 3 utilizes the \"Getting\u2060 the Basics Right\" Lever Tree. A\u2060\u2060\u2060lthough both trees are currently\u2060 linked to the primary structure\u2060\u2060\u2060, they have not yet been consolidated into a single visual model\u2060\u2060. Once you have reviewed the cur\u2060rent documentation, please integ\u2060\u2060rate these components into one u\u2060\u2060nified Lever Tree.\u2060\u2060\u2060\u2060";
const row=(id:string,title:string):Stream=>({id,title,owner_id:'me',customer:'plant',revision:4,plan:{
  ...emptyPlan(),kind:'tree',outcome:'Goal '+id,conditions:[{id:'c',text:'Control '+id}],
  steps:[{id:'s',condition:'c',what:'Check '+id},{id:'t',parent:'s',condition:'c',what:'Confirm '+id}],
  note:'Private discussion',actions:[{id:'a',what:'Private call',who:'Pat',due:'',done:false}],
}});
const root=row('primary','Operational control tier system');
root.plan.objective=true;
root.plan.kind='work';
const rows=[root,row('eng','Engineering'),row('tier3','Get the basics right')];
const map=row('map','Strategy');
map.plan.collection={type:'strategy',title:'Map',entries:[],strategy:{master:root.id,links:[
  {parent:root.id,branch:'c',child:'eng',focus:'purpose'},{parent:root.id,branch:'s',child:'tier3',focus:'purpose'}
]}};

describe('Build a single visual tree from the actual links',()=>{
  it('handles the full review request and preserves every nested step on its own branch',async()=>{
    vi.mocked(loadCollections).mockResolvedValue([map]);
    const before=structuredClone(rows);
    const replace=vi.fn();
    await compose({owner:'me',client:'Plant',rows,objective:root.id,history:[],replace,persist:vi.fn(),
      current:{owner:'me',customer:'plant',base:root,plan:root.plan,title:root.title,dirty:false}},request,new AbortController().signal);
    expect(invokeColleague).not.toHaveBeenCalled();
    const draft=replace.mock.calls[0][0] as WorkspaceDraft;
    expect(draft.base).toBeUndefined();
    expect(draft.mergeSources).toHaveLength(3);
    expect(draft.plan.kind).toBe('tree');
    expect(draft.plan.steps).toHaveLength(10);
    const step=(prefix:string)=>draft.plan.steps!.find(s=>s.what.startsWith(prefix))!;
    expect(step('Get the basics').parent).toBe(step('Check primary').id);
    expect(step('Engineering').parent).toBeUndefined();
    for(const source of ['primary','tier3','eng'])
      expect(step('Confirm '+source).parent).toBe(step('Check '+source).id);
    expect(new Set(draft.plan.steps!.map(s=>s.id)).size).toBe(10);
    expect(JSON.stringify(draft)).not.toMatch(/Private discussion|Private call/);
    expect(rows).toEqual(before);
    expect(currentVersion(draft,rows,'me','Plant')).toBe(true);
    for(const i of [0,1,2]){
      const changed=structuredClone(rows);
      changed[i].revision++;
      expect(currentVersion(draft,changed,'me','Plant')).toBe(false);
    }
    vi.mocked(loadWork).mockResolvedValue(rows);
    vi.mocked(loadCollections).mockResolvedValue([{...map,revision:5}]);
    await expect(saveDraft('me','Plant',draft)).rejects.toThrow(/links changed/);
    expect(saveWork).not.toHaveBeenCalled();
  });

  it('keeps review, existing pair requests and meeting packs separate',()=>{
    expect(linkedTreeRequest(request)).toBe(true);
    expect(linkedTreeRequest('Bring both linked trees together with the master tree.')).toBe(true);
    for(const words of ['Review this tree and its linked trees','Merge the A and B Lever Trees','Make a meeting pack from the linked trees'])
      expect(linkedTreeRequest(words)).toBe(false);
  });

  it('asks instead of filling absent branches or using the wrong customer',()=>{
    for(const patch of [{customer:'other'},{owner_id:'else'},{plan:{...rows[2].plan,deletedOn:'today'}}]){
      const items=[root,rows[1],{...rows[2],...patch}];
      expect(typeof combineLinked(items,'me','Plant',request,map)).toBe('string');
    }
    for(const text of ['Do not integrate these linked trees into one','Combine linked trees into one with “Wrong tree”'])
      expect(typeof combineLinked(rows,'me','Plant',text,map)).toBe('string');
    expect(typeof combineLinked(rows,'me','Plant',request,undefined)).toBe('string');
  });
});
