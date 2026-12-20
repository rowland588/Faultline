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
    for(const q of ['Do not connect the trees','Link a file to Quality','Link a file to the Quality Lever Tree',
      'Link inspection evidence to the Quality Lever Tree','Connect the findings to Shift basics Lever Tree',
      'Link Quality Lever Tree to a file','Link Shift basics Lever Tree to a dashboard','Join the morning meeting','Connect to Microsoft','How do I link two trees?'])
      expect(join(q)).toBeUndefined();
  });
});

describe('Combining saved tree outlines into a separate proposal',()=>{
  it.each(['Merge Shift basics and Quality Lever Trees','Combine the Shift basics Lever Tree with the Quality Lever Tree into one new tree.',
    'Merge the two Lever Trees Shift basics and Quality into a single draft.'])('separates source checks from the authoring brief for %s',words=>{
    const first=row('internal-id','Shift basics',{kind:'work',outcome:'Protect flow',next:'PRIVATE next',
      actions:[{id:'todo',what:'PRIVATE task',who:'PRIVATE assignee',due:'',done:false}]});
    const second=row('other-id','Quality',{outcome:'Keep quality high',discussion:['PRIVATE discussion']});
    const items=[first,second,...rows.slice(2)];
    const before=structuredClone(items);
    const result=join(words,items);
    expect(result?.edge).toBeUndefined();
    expect(result?.merge?.sources).toEqual([{id:first.id,revision:first.revision},{id:second.id,revision:second.revision}]);
    const request=result!.merge!.request;
    expect(request).toMatch(/shared purpose/);
    expect(request).not.toMatch(/PRIVATE|internal-id|other-id|Health and Safety|owner_id|revision/i);
    expect(JSON.parse(request.split('\n').at(-1)!)).toEqual([first,second].map(s=>({title:s.title,nodes:[
      {key:'root',text:s.plan.outcome},{key:'1',text:'Condition'},{key:'1.1',text:'Step'}
    ]})));
    expect(items).toEqual(before);
  });
  it('asks for both whole trees before supplying a brief',()=>{
    for(const words of ['Merge them','Merge both trees','Combine Shift basics and Shift basics Lever Trees',
      'Merge branch 1.1 of Shift basics Lever Tree with Quality','Merge Shift basics and Unknown Lever Trees']){
      const result=join(words);
      expect(result?.message).toBeTruthy();
      expect(result?.merge).toBeUndefined();
      expect(result?.edge).toBeUndefined();
    }
  });
  it('withholds ambiguous, unscoped, unavailable or oversized sources without truncating',()=>{
    const words='Merge Shift basics and Quality Lever Trees';
    for(const items of [[a,b,{...b,id:'second'}],[a,{...b,owner_id:'someone else'}],
      [a,{...b,customer:'elsewhere'}],[a,row('b','Quality',{outcome:'  '})],
      [a,row('b','Quality',{deletedOn:'today'})],[a,row('b','Quality',{outcome:'x'.repeat(12000)})]]){
      const result=join(words,items);
      expect(result?.message).toBeTruthy();
      expect(result?.merge).toBeUndefined();
      expect(result?.edge).toBeUndefined();
    }
  });
});
