import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { LunaDrawer } from '../LunaDrawer';
import { newConversation } from '../conversation';

const none = () => undefined;

describe('the Notes drawer on a customer with nothing yet', () => {
  it('leads with one big Start walk, places New chat by search and keeps New note under More, and has no Continue yet', () => {
    const html = renderToStaticMarkup(createElement(LunaDrawer, {
      all: [], folders: [], onOverview: none, onPick: none, onNewNote: none, onStartWalk: none, onResumeWalk: none, onArtifact: none, onOpenFolder: none, onGone: none,
    }));
    expect(html).toContain('data-walk-start');
    expect(html).toContain('Start walk');
    expect(html).not.toContain('data-walk-continue-last');
    const more = html.indexOf('data-luna-more-acts');
    expect(more).toBeGreaterThan(html.indexOf('data-walk-start'));
    const recent=html.slice(html.indexOf('data-luna-chats'));
    expect(recent).toContain('data-ai-new');
    expect(recent.indexOf('data-ai-new')).toBeLessThan(recent.indexOf('Search chats'));
    expect(html.match(/data-ai-new/g)).toHaveLength(1);
    expect(html.indexOf('data-luna-new-note')).toBeGreaterThan(more);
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
