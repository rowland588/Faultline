/* The reading, in a box he can correct, before anything is built on it. */
import { useRef } from 'react';
import { READING_HEADING } from './shape';

export function linesForBox(text: string): string {
  const start = text.indexOf('\n');
  const body = start >= 0 ? text.slice(start) : text;
  const end = body.search(/\n\s*Nothing was added/i);
  return (end >= 0 ? body.slice(0, end) : body).trim();
}

export function PhotoReadingCard({ text, onUse, onLeave }: { text: string; onUse: (edited: string) => void; onLeave: () => void }) {
  const box = useRef<HTMLTextAreaElement>(null);
  const initial = linesForBox(text);
  return (
    <div data-photo-reading>
      <p>{READING_HEADING}</p>
      <textarea ref={box} className="text-input" rows={8} aria-label="What I read from the board" defaultValue={initial} />
      <p className="sub">A word I could not read is marked [unclear]. Nothing else has been added.</p>
      <div className="ai-card-acts">
        <button type="button" className="btn btn-primary" onClick={() => {
          const edited = box.current?.value ?? initial;
          onUse(edited.trim() === initial.trim() ? 'use this reading' : `use this reading\n${edited}`);
        }}>Use this reading</button>
        <button type="button" className="btn" onClick={onLeave}>Not now</button>
      </div>
    </div>
  );
}
