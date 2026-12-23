import { describe, expect, it } from 'vitest';
import { earlierDecks, retainDecks, selfContainedDeck } from '../earlierDecks';
import { openDocumentRevision } from '../../../colleague/documentRevision';
import type { ConvReport } from '../outputs';

const deck: ConvReport = {
  id:'Dfirst', version:3, title:'Pilot choice', form:'presentation', at:100, updated:101,
  savedOperations:['operation'], sent:[{at:103,to:'test@example.invalid',subject:'Review'}],
  sections:[{id:'start',kind:'text',heading:'Sequence',text:'Both teams together'}],
};
const revised = {...deck, version:4, updated:110, sections:[{...deck.sections[0],text:'Dispatch first'}]};

describe('Previous presentations belong to one conversation', () => {
  it('keeps a prior edition once without copying delivery or operation details', () => {
    const history = retainDecks({},[deck],[revised]);
    const [prior] = earlierDecks(history);
    expect(prior.sections[0].text).toBe('Both teams together');
    expect(prior.version).toBe(3);
    expect(prior.sent).toBeUndefined();
    expect(prior.savedOperations).toBeUndefined();
    expect(retainDecks(history,[deck],[revised])).toEqual({});
    const next = retainDecks(history,[revised],[{...revised,version:5}]);
    expect(earlierDecks(next).map(d=>d.version)).toEqual([3,4]);
    expect(earlierDecks({})).toEqual([]);
  });
  it('ignores retries, unrelated edits, conversions to a new document and absent records', () => {
    for (const after of [undefined,[],[deck],[{...revised,id:'other'}],[deck,{...revised,id:'other'}]]) {
      expect(retainDecks({},[deck],after)).toEqual({});
    }
  });
  it('never uses live data or pictures for historical slides', () => {
    for (const field of [{chartId:'chart'}, {resultId:'result'}, {studyId:'study'}, {evidence:['result']},
      {photos:[{blobKey:'photo',at:75,caption:'Pilot'}]}]) {
      const linked = {...deck,sections:[{...deck.sections[0],...field}]};
      expect(selfContainedDeck(linked)).toBe(false);
      expect(retainDecks({},[linked],[revised])).toEqual({});
    }
    expect(selfContainedDeck({...deck,delivery:'pack'})).toBe(false);
  });
  it('targets explicit revisions of the current deck only', () => {
    const work = {kind:'convreport' as const,id:'Dfirst@4',label:deck.title,href:''};
    const request = 'Revise this deck to start with Engineering';
    expect(openDocumentRevision(request,work,[revised],[])?.report).toBe(revised);
    expect(openDocumentRevision(request,{...work,id:'Dfirst@3'},[revised],[])).toBeUndefined();
    expect(openDocumentRevision('Make a new copy of this deck',work,[revised],[])).toBeUndefined();
    expect(openDocumentRevision('Can we discuss this slide?',work,[revised],[])).toBeUndefined();
  });
});
