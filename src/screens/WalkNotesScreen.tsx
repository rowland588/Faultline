/* WALK NOTES (10 December 2026, the UI review — Rowland's walks had no page of their own; "Notes" meant two things).
 * Every line walk kept with Luna, the newest first: Continue it in voice, or Open it to read what was said. Start walk at the top.
 * Read from the device only; nothing here asks Luna's AI. A project's own notes are its Meeting points. */
import { useCallback, useEffect, useState } from 'react';
import { listAllStudies, onDataChange } from '../db';
import type { ToolStudy } from '../lib/study';
import { isConversation } from '../colleague/conversation';
import { useClientScope } from '../lib/activeClient';
import { customerOfChat } from '../colleague/lunaFolder';
import { customerHistory } from '../colleague/WalkButtons';
import { walksIn, whenSaid, type WalkRef } from '../colleague/walks';
import { setLunaPanel, setPendingWalk } from '../colleague/lunaPanel';
import { nav } from '../state/useRoute';
import { Icon } from '../ui/Icon';
import { PageHeader } from '../ui/parts';

export function WalkNotesScreen() {
  const [all, setAll] = useState<ToolStudy[] | null>(null);
  const load = useCallback(async () => { setAll((await listAllStudies()).filter(isConversation)); }, []);
  useEffect(() => { void load(); return onDataChange(() => void load()); }, [load]);
  const scope = useClientScope();
  const history = customerHistory(all,scope);
  const walks = walksIn(history);
  const owners = new Map(history.map(s => [s.id,customerOfChat(s,scope.lineClient) || 'Unassigned']));
  const walk = (w?: WalkRef) => {
    setPendingWalk(w ? { id: w.id, walk: { resume: true, ...(w.place ? { place: w.place } : {}) } } : { walk: {} });
    setLunaPanel('closed');
    nav(w ? `/ai/conversation?c=${encodeURIComponent(w.id)}` : '/ai/conversation');
  };
  return (
    <div className="page wn" data-walk-notes>
      <PageHeader
        eyebrow="LUNA"
        title="Walk notes"
        back={{ label: 'Luna', to: '/ai' }}
      />
      <button type="button" className="btn btn-primary wn-start" data-walk-notes-start onClick={() => walk()}>
        <Icon name="wave" size="1.2em" /><span>Start line walk</span>
      </button>
      {all === null || !scope.ready ? <p className="sub">Loading your walks…</p>
        : walks.length === 0 ? <p className="sub" data-walk-notes-none>No walks yet. Start one and Luna keeps what you say and photograph as you go.</p>
        : (
          <ul className="wn-list" aria-label="Your walks">
            {walks.map(w => (
              <li key={w.id} className="wn-row" data-walk-note={w.id}>
                <button type="button" className="wn-w" data-walk-note-open aria-label={['Open '+w.title, scope.all && owners.get(w.id)].filter(Boolean).join(' · ')} onClick={() => nav(`/ai?c=${encodeURIComponent(w.id)}`)}>
                  <b>{w.title}</b>
                  <span className="sub">{[scope.all && owners.get(w.id), w.place, whenSaid(w.at)].filter(Boolean).join(' · ')}</span>
                </button>
                <button type="button" className="note-resume" onClick={() => walk(w)} aria-label={['Resume '+w.title, scope.all && owners.get(w.id)].filter(Boolean).join(' · ')} data-walk-note-continue>Resume</button>
              </li>
            ))}
          </ul>
        )}
    </div>
  );
}
