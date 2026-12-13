import { describe, expect, it } from 'vitest';
import type { ColleagueTurn } from '../conversation';
import { cardAnswer, continuedBrief, documentPlace, meetingOpener, onlyAsksToDraft } from '../voiceBrief';
import { authorBrief } from '../documentGrounding';

const question: ColleagueTurn = {
  kind: 'reply',
  id: 'q',
  at: 10,
  documentPlace: 'Unit Two',
  text: 'What should the document help the team at Unit Two do?',
};
const purpose: ColleagueTurn = { kind: 'said', id: 'p', at: 11, heard: 'Help us review label revisions.' };
const offer: ColleagueTurn = { kind: 'reply', id: 'o', at: 12, text: 'Shall I make the document?' };

describe('Voice document continuity', () => {
  it('answers the whole introductory remark and leaves real tasks intact', () => {
    expect(
      meetingOpener("Hi Luna, I have a few things to run through with you today. Let's get started!"),
    ).toBe(true);
    expect(
      meetingOpener(
        'Hello, I’ve got some things I want to walk through with you tonight. Let’s get, let’s get going.',
      ),
    ).toBe(true);
    expect(
      meetingOpener(
        'Hello, I’ve got some things to walk through with you today. Let’s get going. Create a business.',
      ),
    ).toBe(false);
    expect(meetingOpener('Hi, I want to walk the line.')).toBe(false);
  });
  it('clarifies only a place with no purpose', () => {
    expect(documentPlace('Luna, make me a document for Line 4.')).toBe('Line 4');
    expect(documentPlace("I wanted to make a document for Unit Two. It's not in the app right now.")).toBe(
      'Unit Two',
    );
    expect(documentPlace('Make a document for Unit Two to check the label master')).toBeUndefined();
    expect(
      authorBrief('I wanted to make a document for Unit Two about product release', []).writing?.subject,
    ).toContain('Unit Two');
    expect(documentPlace('Set up Unit Two')).toBeUndefined();
    expect(documentPlace("Don't make a document for Unit Two")).toBeUndefined();
  });
  it('keeps the purpose in this chat alone and scopes a short answer to one clear offer', () => {
    const text = continuedBrief('Yeah.', [question, purpose, offer]);
    expect(text).toBe('Make a document for Unit Two. Help us review label revisions.');
    expect(
      continuedBrief('yes', [
        question,
        purpose,
        { ...offer, text: 'Shall I make the document and email it?' },
      ]),
    ).toBeUndefined();
    expect(continuedBrief('yes', [question, purpose, { ...offer, struck: true }])).toBeUndefined();
    expect(continuedBrief('yes', [])).toBeUndefined();
    expect(continuedBrief('not now', [question, purpose, offer])).toBeUndefined();
    expect(continuedBrief('Open projects', [question])).toBeUndefined();
    expect(continuedBrief('Cancel', [question])).toBeUndefined();
  });
  it('can skip redundant drafting questions without accepting a second action',()=>{
    expect(onlyAsksToDraft('Shall I make the document?')).toBe(true);
    expect(onlyAsksToDraft('Shall I make the document and email it?')).toBe(false);
    expect(onlyAsksToDraft('Which product is the trial for?')).toBe(false);
  });
  it('reserves a conversational yes for one standalone draft', () => {
    for (const phrase of ['yeah', 'Yes please!', 'Yep']) {
      expect(cardAnswer(phrase, true)?.answer).toBe('yes');
      expect(cardAnswer(phrase, false)).toBeNull();
    }
    expect(cardAnswer('yeah but wait', true)).toBeNull();
    expect(cardAnswer('not now', true)?.answer).toBe('no');
    expect(cardAnswer('Yes, do it', false)?.answer).toBe('yes');
  });
});

it('handles meeting greetings without losing a task, and keeps named offers tied to the matching brief', () => {
  expect(meetingOpener('Good morning, ready to get going?')).toBe(true);
  expect(meetingOpener('I have a few things to work through with you.')).toBe(true);
  expect(meetingOpener('Good morning, ready to get going? Open my workbook.')).toBe(false);
  const named = {...offer,text:'Shall I make the speed-and-waste sheet?'};
  const job = {...purpose,heard:'Compare speed and waste. Start at 1000.'};
  expect(continuedBrief('Yes',[question,job,named])).toContain('Unit Two');
  expect(continuedBrief('Yes',[question,purpose,named])).toBeUndefined();
  expect(continuedBrief('Yes',[question,job,{...offer,text:'Would you like me to make that for Unit Two now?'}])).toContain('1000');
  expect(continuedBrief('Yes',[question,job,{...offer,text:'Would you like me to make that for Unit Three now?'}])).toBeUndefined();
  expect(continuedBrief('Yes',[question,job,{...named,artifactId:'already-done'}])).toBeUndefined();
});
