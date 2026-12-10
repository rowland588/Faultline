/* WALK NOTES (10 December 2026, the UI review — Rowland's walks had no page of their own; "Notes" meant two things).
 * Every line walk kept with Luna, the newest first: Continue it in voice, or Open it to read what was said. Start walk at the top.
 * Read from the device only; nothing here asks Luna's AI. A project's own notes are its Meeting points. */
import { useCallback, useEffect, useState } from 'react';
import { listAllStudies, onDataChange } from '../db';
import type { ToolStudy } from '../lib/study';
import { isConversation } from '../colleague/conversation';
import { useWalks } from '../colleague/WalkButtons';
import { whenSaid, type WalkRef } from '../colleague/walks';
import { setLunaPanel, setPendingWalk } from '../colleague/lunaPanel';
import { nav } from '../state/useRoute';
import { Icon } from '../ui/Icon';
import { PageHeader } from '../ui/parts';

export function WalkNotesScreen() {
  const [all, setAll] = useState<ToolStudy[] | null>(null);
  const load = useCallback(async () => { setAll((await listAllStudies()).filter(isConversation)); }, []);
  useEffect(() => { void load(); return onDataChange(() => void load()); }, [load]);
  const walks = useWalks(all);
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
        says="Every line walk you have kept with Luna, the newest first. Continue one in voice, or open it to read what was said."
        back={{ label: 'Luna', to: '/ai' }}
      />
      <button type="button" className="btn btn-primary wn-start" data-walk-notes-start onClick={() => walk()}>
        <Icon name="wave" size="1.2em" /><span>Start walk</span>
      </button>
      {all === null ? <p className="sub">Loading your walks…</p>
        : walks.length === 0 ? <p className="sub" data-walk-notes-none>No walks yet. Start one and Luna keeps what you say and photograph as you go.</p>
        : (
          <ul className="wn-list" aria-label="Your walks">
            {walks.map(w => (
              <li key={w.id} className="wn-row" data-walk-note={w.id}>
                <div className="wn-w">
                  <b>{w.title}</b>
                  <span className="sub">{[w.place, whenSaid(w.at)].filter(Boolean).join(' · ')}</span>
                </div>
                <span className="wn-acts">
                  <button type="button" className="btn" onClick={() => walk(w)} aria-label={`Continue ${w.title}`} data-walk-note-continue>Continue</button>
                  <button type="button" className="btn wn-open" onClick={() => nav(`/ai?c=${encodeURIComponent(w.id)}`)} aria-label={`Open ${w.title}`} data-walk-note-open>Open</button>
                </span>
              </li>
            ))}
          </ul>
        )}
    </div>
  );
}
