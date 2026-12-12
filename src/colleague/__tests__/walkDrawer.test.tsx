import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { LunaDrawer } from '../LunaDrawer';
import { newConversation } from '../conversation';

const none = () => undefined;

describe('the Notes drawer on a customer with nothing yet', () => {
  it('puts both creation controls in the empty Notes section and keeps New chat by search', () => {
    const html = renderToStaticMarkup(createElement(LunaDrawer, {
      all: [], folders: [], onOverview: none, onPick: none, onNewNote: none, onStartWalk: none, onResumeWalk: none, onArtifact: none, onOpenFolder: none, onGone: none,
    }));
    const notes = html.match(/data-luna-notes[^>]*>([\s\S]*?)<\/section>/)?.[1];
    expect(notes).toContain('Start line walk');
    expect(notes).toContain('data-luna-new-note');
    expect(notes).toContain('No notes yet.');
    expect(notes).not.toContain('<details');
    expect(html.match(/data-walk-start/g)).toHaveLength(1);
    expect(html).not.toContain('data-walk-continue-last');
    const recent=html.slice(html.indexOf('data-luna-chats'));
    expect(recent).toContain('data-ai-new');
    expect(recent.indexOf('data-ai-new')).toBeLessThan(recent.indexOf('Search chats'));
    expect(html.match(/data-ai-new/g)).toHaveLength(1);
  });

  it('offers Continue walk – place, when, once a walk is kept', () => {
    const at = Date.now() - 3600_000;
    const note = newConversation({ id: 'w1', at, name: 'AI Mode', note: true });
    const f = note.facts as unknown as Record<string, unknown>;
    f.turns = [{ id: 't1', at, kind: 'typed', text: 'divider jammed' }];
    f.position = { at, how: 'said', line: 'U3 Divider' };
    const html = renderToStaticMarkup(createElement(LunaDrawer, {
      all: [{ ...note, updatedAt: at }], folders: [], onOverview: none, onPick: none, onNewNote: none, onStartWalk: none, onResumeWalk: none, onArtifact: none, onOpenFolder: none, onGone: none,
    }));
    expect(html).toContain('data-walk-continue-last');
    expect(html).toContain('Continue walk – U3 Divider, today');
  });
});
