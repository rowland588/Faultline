import {describe,expect,it} from 'vitest';
import {treeJoin} from '../treeJoin';
import type {Plan,Stream} from '../tracker';

const row=(id:string,title:string,plan:Partial<Plan>={}):Stream=>({
  owner_id:'me',customer:'site',revision:3,id,title,
  plan:{kind:'tree',status:'Active',outcome:'Goal',conditions:[{id:'c'+id,text:'Condition'}],
    steps:[{id:'s'+id,condition:'c'+id,what:'Step'}],next:'',note:'Private text',review:'',dashboard:'',actions:[],history:[],...plan}
});
const a=row('a','Shift basics'),b=row('b','Quality');
const rows=[a,b,row('c','Health and Safety')];
const join=(words:string,items=rows)=>treeJoin(items,'me','Site',words);
const goals={parent:'a',branch:'purpose',child:'b',focus:'purpose'};
describe('Propose a strategy map connection',()=>{
  it.each([
    'Join the Shift basics and Quality Lever Trees.',
    'Luna, could you connect the Shift basics Lever Tree with Quality?',
    'Link the Quality Lever Tree under the Shift basics Lever Tree.',
    'Join Lever Trees “Shift basics” and “Quality”.'
  ])('prefills goals without writing for %s',words=>{
    const before=structuredClone(rows);
    const proposal=join(words);
    expect(proposal?.edge).toEqual(goals);
    expect(JSON.stringify(proposal)).not.toMatch(/Private text|saved/i);
    expect(rows).toEqual(before);
  });
  it('resolves numbered branches and complete titles containing and',()=>{
    expect(join('Connect Shift basics Lever Tree branch 1 to Quality Lever Tree')?.edge).toEqual({...goals,branch:'ca'});
    expect(join('Link Quality to branch 1.1 of the Shift basics Lever Tree')?.edge).toEqual({...goals,branch:'sa'});
    expect(join('Connect branch 1 of Shift basics Lever Tree to step 1.1 of Quality Lever Tree')?.edge).toEqual({...goals,branch:'ca',focus:'sb'});
    expect(join('Join Shift basics and Health and Safety Lever Trees')?.edge).toEqual({...goals,child:'c'});
  });
  it('requires unique available endpoints for this customer and owner',()=>{
    const words='Link Shift basics Lever Tree to Quality Lever Tree';
    for(const other of [{...b,owner_id:'you'},{...b,customer:'elsewhere'},row('b','Quality',{deletedOn:'today'}),
      row('b','Quality',{kind:'work',outcome:'',conditions:[]}),row('b','Quality',{outcome:''}),
      row('b','Quality',{collection:{type:'presentation',title:'Presentation',entries:[]}})]){
      expect(join(words,[a,other])?.edge).toBeUndefined();
    }
    expect(join(words,[a,b,{...b,id:'private',owner_id:'you'}])?.edge).toEqual(goals);
    expect(join(words,[a,b,{...b,id:'other'}])?.edge).toBeUndefined();
    expect(treeJoin(rows,'','Site',words)?.edge).toBeUndefined();
    expect(treeJoin(rows,'me','',words)?.edge).toBeUndefined();
    expect(join('Join Shift basics and Shift basics Lever Trees')?.edge).toBeUndefined();
    expect(join('Link branch 2 of Shift basics Lever Tree to Quality')?.edge).toBeUndefined();
  });
  it('rejects duplicates and loops using the existing map',()=>{
    for(const link of [goals,{...goals,parent:'b',child:'a'}]){
      const cfg={links:[link]};
      expect(treeJoin(rows,'me','Site','Join Shift basics and Quality Lever Trees',cfg)?.edge).toBeUndefined();
      expect(cfg.links).toEqual([link]);
    }
  });
  it('clarifies merge requests and leaves unrelated actions alone',()=>{
    const answer=join('Merge Shift basics and Quality Lever Trees');
    expect(answer?.message).toMatch(/one draft/);
    expect(answer?.edge).toBeUndefined();
    expect(join('Join these two Lever Trees')?.message).toMatch(/full names/);
    for(const q of ['Do not connect the trees','Link a file to Quality','Link a file to the Quality Lever Tree','Join the morning meeting','Connect to Microsoft','How do I link two trees?'])
      expect(join(q)).toBeUndefined();
  });
});
