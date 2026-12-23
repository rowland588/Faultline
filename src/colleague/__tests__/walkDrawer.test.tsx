import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { customerHistory, incomingChat, visibleChat } from '../WalkButtons';
import { newLunaFolder } from '../lunaFolder';
import { walksIn, planWalk } from '../walks';
import { clientScope } from '../../lib/activeClient';
import { LunaDrawer } from '../LunaDrawer';
import { newConversation } from '../conversation';

const scope = vi.hoisted(() => ({ ready: true }));
vi.mock('../../lib/activeClient', async importOriginal => {
  const original = await importOriginal<typeof import('../../lib/activeClient')>();
  return { ...original, useClientScope: () => ({ ...original.clientScope([], [], ''), ready: scope.ready }) };
});
beforeEach(() => { scope.ready = true; });

const none = () => undefined;

describe('the Notes drawer on a customer with nothing yet', () => {
  it('puts both creation controls in the empty Notes section and puts New chat first in navigation', () => {
    const html = renderToStaticMarkup(createElement(LunaDrawer, {
      all: [], folders: [], onOverview: none, onReports: none, onTools: none, onPick: none, onNewNote: none, onStartWalk: none, onResumeWalk: none, onArtifact: none, onOpenFolder: none, onGone: none,
    }));
    const notes = html.match(/data-luna-notes[^>]*>([\s\S]*?)<\/section>/)?.[1];
    expect(notes).toContain('Start line walk');
    expect(notes).toContain('data-luna-new-note');
    expect(notes).not.toContain('No notes yet.');
    expect(notes).not.toContain('Talk with Luna as you go');
    expect(notes).not.toContain('<details');
    expect(html.match(/data-walk-start/g)).toHaveLength(1);
    expect(html).not.toContain('data-walk-continue-last');
    expect(html.indexOf('data-ai-new')).toBeLessThan(html.indexOf('data-luna-projects'));
    expect(html).toContain('Search chats');
    expect(html.match(/data-ai-new/g)).toHaveLength(1);
  });

  it('offers Continue walk – place, when, once a walk is kept', () => {
    const at = new Date().setHours(12, 0, 0, 0);
    const note = newConversation({ id: 'w1', at, name: 'AI Mode', note: true });
    const f = note.facts as unknown as Record<string, unknown>;
    f.turns = [{ id: 't1', at, kind: 'typed', text: 'divider jammed' }];
    f.position = { at, how: 'said', line: 'U3 Divider' };
    const html = renderToStaticMarkup(createElement(LunaDrawer, {
      all: [{ ...note, updatedAt: at }], folders: [], onOverview: none, onReports: none, onTools: none, onPick: none, onNewNote: none, onStartWalk: none, onResumeWalk: none, onArtifact: none, onOpenFolder: none, onGone: none,
    }));
    expect(html.match(/data-walk-continue-last/g)).toHaveLength(1);
    expect(html).toContain('data-walk-resume="w1"');
    expect(html).toContain('Continue walk – U3 Divider, today');
    scope.ready = false;
    const pending = renderToStaticMarkup(createElement(LunaDrawer, {
      all: [note], folders: [], onOverview: none, onReports: none, onTools: none, onPick: none, onNewNote: none, onStartWalk: none, onResumeWalk: none, onArtifact: none, onOpenFolder: none, onGone: none,
    }));
    expect(pending).not.toContain('data-walk-continue-last');
  });
});

describe('Following a chat link during a customer switch', () => {
  const cs = { ...clientScope([], [], ''), ready: true, client: 'Wye', clients: ['Wye', 'Vale'] };
  const chat = newConversation({ id: 'other', at: 1, client: 'Vale', folderId: 'p', name: 'Handover', ownerId: 'me' });
  const folder = newLunaFolder({ id: 'p', at: 1, client: 'Vale', name: 'Operations' });
  const state = { cs, openId: 'old', viewer: 'me', all: [chat], folders: [folder] };
  it('restores only a visible project in the active scope, including personal projects',()=>{
    const personal=newConversation({id:'private',at:1,folderId:'p',name:'Draft',ownerId:'me'});
    const project=newLunaFolder({id:'p',at:1,name:'Plan',ownerId:'me'});
    const personalScope={...state,cs:{...cs,client:''},all:[personal],folders:[project]};
    expect(visibleChat('private',personalScope)).toBe(personal);
    expect(visibleChat('other',state)).toBeUndefined();
    expect(visibleChat('private',{...personalScope,cs})).toBeUndefined();
    expect(visibleChat('private',{...personalScope,folders:[folder]})).toBeUndefined();
    expect(visibleChat('private',{...personalScope,viewer:'another'})).toBeUndefined();
    expect(visibleChat('private',{...personalScope,folders:[{...project,deletedAt:1}]})).toBeUndefined();
  });
  it('identifies only a fresh link in the incoming customer history', () => {
    expect(incomingChat('other', 'Vale', state)).toBe(chat);
    expect(incomingChat('other', 'Wye', state)).toBeUndefined();
    expect(incomingChat('other', '', state)).toBeUndefined();
    expect(incomingChat('other', 'Vale', { ...state, openId: 'other' })).toBeUndefined();
    expect(incomingChat('other', 'Vale', { ...state, viewer: 'someone' })).toBeUndefined();
    expect(incomingChat('other', 'Vale', { ...state, cs: { ...cs, ready: false } })).toBeUndefined();
    expect(incomingChat('other', 'Vale', { ...state, cs: { ...cs, clients: ['Wye'] } })).toBeUndefined();
  });
  it('resets when a project is missing, belongs elsewhere or has been archived', () => {
    for (const folders of [null, [], [{ ...folder, ownerId: 'someone' }],
      [newLunaFolder({ id: 'p', at: 1, client: 'Wye', name: 'Operations' })],
      [{ ...folder, facts: { ...folder.facts, projectArchivedAt: 22 } }]]) {
      expect(incomingChat('other', 'Vale', { ...state, folders })).toBeUndefined();
    }
  });
});

describe('Customer walk history', () => {
  const walk = (id:string, at:number, client?:string, folderId?:string) => {
    const note = newConversation({id, at, client, folderId, startedWalk:true, name:'Line 2'});
    Object.assign(note.facts,{turns:[{id, at, kind:'typed', text:'Check the film'}],position:{at,how:'said',line:'Line 2'}});
    return note;
  };
  const records = [walk('loose',500),walk('project',400,undefined,'personal'),walk('onion',300,'Produce'),walk('bread',200,'Bakery')];
  const scope = (client:string) => ({...clientScope([],[],''),client,clients:['Bakery','Produce'],ready:true});
  it('offers only this customer for voice and the walk list, even when the unassigned Line 2 is newer', () => {
    for (const [customer,id] of [['Bakery','bread'],['Produce','onion']]) {
      const walks = walksIn(customerHistory(records,scope(customer)));
      expect(walks.map(w => w.id)).toEqual([id]);
      expect(planWalk({kind:'continue',place:''},walks)).toMatchObject({kind:'resume',walk:{id}});
    }
  });
  it('keeps independent records, project choices and pending scope distinct', () => {
    const active = scope('Bakery');
    expect(customerHistory(records,{...active,ready:false})).toEqual([]);
    expect(customerHistory(records,scope(''))).toEqual(records);
    expect(customerHistory(records,active,'personal').map(s=>s.id)).toEqual(['project']);
    expect(customerHistory(records,{...active,clients:['Bakery']} ).map(s=>s.id)).toEqual(['bread']);
  });
});
