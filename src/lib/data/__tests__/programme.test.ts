import { asksAboutProgramme,needProgramme,programmeEvidence } from '../programmeReview';
import { writingRequest } from '../../../colleague/knowledgeDocuments';
import { describe,expect,it } from 'vitest';
import { cadence,changeCadence,programmeRequest,readProgramme,schedule } from '../programme';
import { proposalPages,printableProposal } from '../programmePrint';
import type { ConvReport } from '../outputs';

const text=(heading:string,text:string)=>({kind:'text' as const,heading,text});
const fields=['Clean handover','Pass a traceable record','Invite doubt','Ask the receiver first','Sketch an example','Choose a trial','Bring the record','Keep or adapt','Review in the tier meeting'];
const sections=[
  text('Purpose','Hold <script> & learn'),text('Question','Private doubt?'),
  text('Conditions','Clean handover\nDaily learning\nShared aim\nOpen challenge\nVisible evidence'),
  ...['Planning','Mixing','Packing'].map(name=>text(name,fields.join('\n'))),
];
describe('Private transformation proposals',()=>{
  it('distinguishes drafting a programme from teaching or presenting it',()=>{
    expect(writingRequest('Build a training guide on The improvement programme — ideas, projects and savings over time')?.kind).toBe('training guide');
    expect(writingRequest('Draft a presentation about our transformation roadmap')?.kind).toBe('presentation');
    expect(writingRequest('Draft a transformation programme with workshops and training')?.kind).toBe('transformation programme');
  });
  it('keeps ordinary debate out of authoring and resolves only a clear cadence',()=>{
    expect(programmeRequest('Should we have a transformation programme?')).toBe(false);
    expect(programmeRequest('Draft our transformation programme')).toBe(true);
    expect(changeCadence('Should the transformation programme use two-week modules?')).toBeUndefined();
    expect(changeCadence('Revise the transformation programme to three-week modules')).toBe(3);
    expect(changeCadence('Change the transformation programme to two-week modules or three-week modules')).toBe(0);
    expect(cadence('use 3 weeks per module')).toBe(3);
    expect(cadence('Use four-week cycles')).toBe(0);
  });
  it('rejects disconnection, partial modules and hard-coded timing',()=>{
    for (const wrong of [fields.slice(1),['Unrelated',...fields.slice(1)],[...fields.slice(0,-1),'Review in week two']])
      expect(readProgramme([...sections.slice(0,-1),text('Dispatch',wrong.join('\n'))],2)).toBeUndefined();
    expect(readProgramme([...sections,sections[3]],2)).toBeUndefined();
  });
  it('reads a saved proposal without treating a request for work or general advice as recall',()=>{
    expect(asksAboutProgramme('When is the review in our revised programme?')).toBe(true);
    expect(asksAboutProgramme('What evidence should we bring?',true)).toBe(true);
    for(const words of ['What evidence should a transformation programme include?',
      'Move Dispatch first in the programme and update the workshops.',
      'Which weeks are in our programme? Export the roadmap.',
      'What is a trust habit?'])expect(asksAboutProgramme(words),words).toBe(false);
    const report={title:'Doors',version:3,programme:{...readProgramme(sections,3)!,sequenceTurn:'secret'},sourceNote:'Internal'} as ConvReport;
    const evidence=programmeEvidence(report);
    expect(evidence).toContain('"reviewWeek":9');
    expect(evidence).toContain('"practice":"Choose a trial"');
    expect(evidence).not.toMatch(/secret|Internal|Private doubt/);
    expect(programmeEvidence({...report,programme:undefined})).toBe(needProgramme);
  });
  it('recomputes every review without changing module decisions or exporting private context',async()=>{
    const original=readProgramme(sections,2)!;
    const updated={...original,weeks:3};
    expect(schedule(updated).map(m=>[m.start,m.end])).toEqual([[1,3],[4,6],[7,9]]);
    expect(schedule(original).map(m=>m.end)).toEqual([2,4,6]);
    const report={programme:updated,title:'Private draft',version:2,id:'Demo',sourceNote:'Internal'} as ConvReport;
    const pages=proposalPages(report);
    expect(pages).toHaveLength(4);
    const html=await printableProposal(pages).text();
    expect(html).toContain('Week 9 review');
    expect(html).toContain('&lt;script&gt; &amp; learn');
    expect(html).not.toMatch(/Private|Internal|<script|Week 6 workshop/);
  });
});
