import {describe,expect,it} from 'vitest';
import {clientCopy,edition,sheets,trainerCopy} from './publication';

const page={heading:'Check the batch',body:'Compare like for like.',question:'What changed?',answer:'TRAINER ONLY',detail:'HIDDEN'};
const original={id:'a3355cc2-af34',title:'INTERNAL',origin:{title:'SECRET',revision:2,at:'2026-12-17T15:27:00Z',links:3},
  pages:[page,{...page,body:'EXCLUDED'},{...page,heading:'Check the next run'}]};

describe('Workspace editions for a meeting',()=>{
  it('requires an explicit valid selection and title',()=>{
    for(const indices of [[],[-1],[0,3],[0.1],[NaN]]) expect(clientCopy(original,'Brief',indices)).toBeUndefined();
    expect(clientCopy(original,'  ',[0])).toBeUndefined();
    expect(clientCopy(original,'x'.repeat(96),[0])).toBeUndefined();
  });
  it('retains the edition and order without copying hidden data or editing the source',()=>{
    const before=structuredClone(original);
    const copy=clientCopy(original,'Finish review',[2,0,2])!;
    expect(copy.pages.map(p=>p.heading)).toEqual(['Check the batch','Check the next run']);
    expect(copy.reference).toBe('Revision 2 · 2026-12-17 · A3355CC2');
    expect(JSON.stringify(copy)).not.toMatch(/TRAINER|HIDDEN|EXCLUDED|SECRET|INTERNAL/);
    copy.pages[0].heading='Changed';
    expect(original).toEqual(before);
    expect(trainerCopy(original).pages[0].answer).toBe('TRAINER ONLY');
    expect(edition({...original,origin:undefined})).toBe('Saved edition · A3355CC2');
  });
  it('balances sheets and preserves every point once in order',()=>{
    for(let n=1;n<=10;n++){
      const pages=Array.from({length:n},(_,i)=>({...page,heading:String(i)}));
      const groups=sheets(trainerCopy({...original,pages}));
      expect(groups.every(g=>g.pages.length<=4 && (n===1||g.pages.length>=2))).toBe(true);
      expect(groups.flatMap(g=>g.pages)).toEqual(pages);
    }
  });
});
