import {describe,it,expect} from 'vitest';
import {filingRequest,evidence,snapshot} from '../work/collection';
import {approved} from '../work/review';
import {emptyPlan,type Stream} from '../work/tracker';
import {fileType} from '../work/EvidenceFiles';
import {registeredSource,sourceOf} from '../../lib/data/sources';
import type {ToolStudy} from '../../lib/study';

describe('customer evidence',()=>{
  it('distinguishes filing from questions, conversations and presentation approval',()=>{
    expect(filingRequest('Luna, please move that to the evidence folder.')).toEqual(evidence);
    expect(filingRequest('Add it to Friday’s review.')).toEqual({type:'presentation',title:'Friday’s review'});
    expect(filingRequest('Put this in a presentation called Line review')).toEqual({type:'presentation',title:'Line review'});
    for(const text of ['Should we put that in evidence?', 'Do not file it in evidence','Show the team my report','Add it to my work'])
      expect(filingRequest(text)).toBeUndefined();
  });
  it('keeps only the finding and its source reference',()=>{
    const source={kind:'Report',name:'Check',at:2,href:'/ai?c=A',excerpt:'12 minutes',privateNotes:'extra'};
    expect(snapshot(source)).toEqual({key:'Report|/ai?c=A',name:'Check',at:2,kind:'Report',excerpt:'12 minutes'});
  });
  it('only includes explicitly selected evidence attached to an included node',()=>{
    const plan={...emptyPlan(),outcome:'Deliver on plan',conditions:[{id:'C',text:'Flow'}],
      steps:[{id:'S',condition:'C',what:'Check flow'}],evidenceLinks:{C:['photo'],S:['report']}};
    const row:Stream={id:'tree',owner_id:'owner',customer:'bakery',plan,revision:1,title:'Capacity'};
    const links=new Map([['photo',{name:'Private',excerpt:'Excluded'}],['report',{name:'Report',excerpt:'12 minutes'}]]);
    const pick=new Set(['tree','tree-tree',JSON.stringify(['proof','tree','S','report'])]);
    expect(approved([row],pick,links)[0].branches).toEqual([]);
    pick.add('tree-branch-C');
    const branch=approved([row],pick,links)[0].branches[0];
    expect(branch.proof).toEqual([]);
    expect(branch.stepProof).toEqual([[links.get('report')]]);
    expect(JSON.stringify(branch)).not.toContain('Private');
  });
  it('prevents active use of binned registrations and rejects active content uploads',()=>{
    const row={id:'book',tool:'source',createdAt:1,facts:{source:{kind:'workbook',name:'Example',fileId:'file',inBinAt:2}}} as unknown as ToolStudy;
    expect(registeredSource(row)?.id).toBe('book');
    expect(sourceOf(row)).toBeUndefined();
    for(const file of ['image.svg','demo.html','book.pptx.exe','constructor'])expect(fileType(file)).toBeUndefined();
    for(const file of ['LINE.JPG','clip.MP4','slides.pptx','handout.pdf','study.docx'])expect(fileType(file)).toBeTruthy();
  });
});
