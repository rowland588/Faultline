import 'fake-indexeddb/auto';
import {IDBFactory} from 'fake-indexeddb';
import {beforeEach,it,expect,vi} from 'vitest';
import {emptyPlan,type Stream} from '../tracker';
import type {WorkspaceSession} from '../WorkspaceLuna';

beforeEach(()=>{vi.stubGlobal('indexedDB',new IDBFactory());vi.resetModules();});
const make=()=>import('../returnPoint').then(m=>m.deviceThreads('owner','Sample Bakery'));
const base:Stream={id:'tree',owner_id:'owner',customer:'sample bakery',title:'Waste',revision:3,
  plan:{...emptyPlan(),kind:'tree',objective:true,conditions:[{id:'packing',text:'Trace waste'}]}};
const thread=():WorkspaceSession=>({objective:'tree',node:'packing',history:['You · Give me the board','Luna · Ready to review'],
  draft:{input:'Keep both shifts',top:73,follow:false},item:{owner:'owner',customer:base.customer,base,dirty:true,title:base.title,
    materialDraft:true,plan:{...base.plan,materials:[{id:'draft',title:'Huddle',pages:[{heading:'Test',body:'Both shifts',question:'',answer:''}]}]}}});
it('reopens separate threads a day later, keeping proposal, reading position and text but no approvals',async()=>{
  const first=await make(),active=thread();
  await first.write({draft:{input:'Unrelated question'},history:[]});
  const start=Date.now();
  const clock=vi.spyOn(Date,'now').mockReturnValue(start+500);
  try{
    await first.write({...active,choice:{kind:'tree',ids:['tree']},proposal:'do not replay',request:'prior instruction'});
    clock.mockReturnValue(start+86400000);
    const saved=await (await make()).read([base]);
    expect(saved).toHaveLength(2);
    expect(saved[0].session).toEqual(active);
    expect(saved[1].session.draft.input).toBe('Unrelated question');
    expect(base.plan.materials).toBeUndefined();
  }finally{clock.mockRestore();}
});
it('checks current ownership, customer, deletion and objective eligibility before displaying work',async()=>{
  await (await make()).write(thread());
  const {deviceThreads}=await import('../returnPoint');
  for(const [user,name] of [['owner','Elsewhere'],['other','Sample Bakery'],['','Sample Bakery']])
    expect(await deviceThreads(user,name).read([base])).toHaveLength(0);
  for(const row of [{...base,owner_id:'someone'},{...base,customer:'other'},{...base,plan:{...base.plan,deletedOn:'today'}},
    {...base,plan:{...base.plan,objective:false}}])expect(await (await make()).read([row])).toHaveLength(0);
  expect(await (await make()).read([])).toHaveLength(0);
});
it('does not silently rebase a proposal onto a newer edition',async()=>{
  await (await make()).write(thread());
  const newer={...base,revision:4,title:'Different'};
  const [result]=await (await make()).read([newer]);
  expect(result.stale).toBe(true);
  expect(result.session.item?.base?.revision).toBe(3);
  expect(result.session.item?.plan.materials?.[0].title).toBe('Huddle');
  expect(newer.plan.materials).toBeUndefined();
});
it('serialises fast typing and refuses an older tab overwriting the latest text',async()=>{
  const a=await make(),b=await make();
  await a.write(thread());
  const [earlier]=await b.read([base]);
  const text=thread();
  const writes=['s','se','sec','second'].map(input=>{text.draft.input=input;return a.write(text);});
  await Promise.all(writes);
  await expect(b.write(earlier.session)).rejects.toThrow('Another tab');
  const [last]=await (await make()).read([base]);
  expect(last.session.draft.input).toBe('second');
});
