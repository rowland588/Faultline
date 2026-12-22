import {afterEach,beforeEach,expect,it,vi} from 'vitest';
import {clearPhotoQuestions,keepQuestion,followupDraft,photoDraft,recoverQuestion} from '../../lib/photoDraft';

const saved = {id:'a',ownerId:'me',facts:{}};
const photo = {id:'P1',kind:'photo'};
const scope = photoDraft('me',saved,'Alpha','f','rail',photo)!;
beforeEach(()=>{
  const data: Record<string,string> = {};
  vi.stubGlobal('sessionStorage', Object.assign(data,{
    getItem:(k:string)=>data[k]??null,
    setItem:(k:string,v:string)=>{ data[k]=v; },
    removeItem:(k:string)=>{ delete data[k]; },
  }));
});
afterEach(()=>{vi.unstubAllGlobals();vi.useRealTimers();});

it('only recovers a typed question in its original conversation, account and photo context',()=>{
  expect(photoDraft('other',saved,'Alpha','f','rail',photo)).toBeUndefined();
  expect(photoDraft(undefined,saved,'Alpha','f','rail',photo)).toBeUndefined();
  expect(photoDraft('me',{...saved,deletedAt:123},'Alpha','f','rail',photo)).toBeUndefined();
  expect(photoDraft('me',{...saved,facts:{archivedChat:true}},'Alpha','f','rail',photo)).toBeUndefined();
  for (const next of [
    photoDraft('me',{...saved,id:'b'},'Alpha','f','rail',photo),
    photoDraft('me',saved,'Beta','f','rail',photo),
    photoDraft('me',saved,'Alpha','g','rail',photo),
    photoDraft('me',saved,'Alpha','f','wrapper',photo),
    photoDraft('me',saved,'Alpha','f','rail',{...photo,id:'P2'}),
    photoDraft('me',saved,'Alpha','f','rail',{...photo,struck:true}),
    photoDraft('me',saved,'Alpha','f','rail',{...photo,kind:'reply'}),
  ]) {
    keepQuestion(scope,'Check this guard');
    expect(recoverQuestion(scope)).toBe('Check this guard');
    expect(recoverQuestion(next!)).toBe('');
  }
});

it('forgets a cleared, expired or signed-out draft without disturbing unrelated storage',()=>{
  vi.useFakeTimers();
  sessionStorage.setItem('other','kept');
  keepQuestion(scope,'first');
  keepQuestion(scope,' ');
  expect(recoverQuestion(scope)).toBe('');
  keepQuestion(scope,'second');
  vi.advanceTimersByTime(12*60*60*1000);
  expect(recoverQuestion(scope)).toBe('');
  keepQuestion(scope,'third');
  clearPhotoQuestions();
  expect(recoverQuestion(scope)).toBe('');
  expect(sessionStorage.getItem('other')).toBe('kept');
});

it('ignores malformed and unavailable storage',()=>{
  sessionStorage.setItem(scope.key,'{');
  expect(recoverQuestion(scope)).toBe('');
  vi.stubGlobal('sessionStorage',undefined);
  expect(()=>keepQuestion(scope,'hello')).not.toThrow();
  expect(recoverQuestion(scope)).toBe('');
  expect(clearPhotoQuestions).not.toThrow();
});

it('keeps a personal follow-up in the same tab, user, chat and reply only',()=>{
  const answer = {id:'r',kind:'reply'};
  const slot = photoDraft('me',saved,'','folder','subject',answer)!;
  const local = followupDraft(slot,'',answer)!;
  expect(followupDraft(undefined,'',answer)).toBeUndefined();
  expect(followupDraft(slot,'Customer',answer)).toBeUndefined();
  expect(followupDraft(slot,'',photo)).toBeUndefined();
  expect(followupDraft(slot,'',{...answer,struck:true})).toBeUndefined();
  keepQuestion(local,'Test one department');
  expect(recoverQuestion(local)).toBe('Test one department');
  expect(recoverQuestion(slot)).toBe('');
  expect(recoverQuestion({...local,key:local.key+'-other'})).toBe('');
  expect(recoverQuestion({...local,reply:'new'})).toBe('');
  keepQuestion(local,'Another question');
  expect(recoverQuestion({...local,scope:'another folder'})).toBe('');
  keepQuestion(local,'Private follow-up');
  clearPhotoQuestions();
  expect(recoverQuestion(local)).toBe('');
});
