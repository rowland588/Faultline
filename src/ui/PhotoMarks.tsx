import {useState} from 'react';
import type {MediaPin} from '../types';
import {uid} from '../lib/ids';
import PinImage, {type Pin} from '../snag/PinImage';

/** THE MARKS ON A PICTURE — the walk's own pins (snag/PinImage) on any photo.
 *  Rowland, 6 October: "press the picture and then say what's wrong within
 *  the picture at certain locations." Tap a spot: a numbered pin and "What's
 *  wrong here?". Tap a pin: change its words, move it (tap the picture while
 *  it is chosen) or delete it. The words are listed under the picture by
 *  number — the same numbers the paper prints beside it (lib/testReport). */
export function Marks({ src, pins, onPins, general }: { general?: boolean; src: string; pins: MediaPin[]; onPins?: (next: MediaPin[]) => void }) {
  const [move, setMove] = useState<{x:number;y:number}|null>(null);
  const [chosen, setChosen] = useState<string | null>(null);
  const [draft, setDraft] = useState<{ x: number; y: number } | null>(null);
  const [words, setWords] = useState('');
  const on = pins.find(p => p.id === chosen);
  const n = on ? pins.indexOf(on) + 1 : pins.length + 1;

  const place = (x: number, y: number) => {
    if (!onPins) return;
    if (on) { setMove({x,y}); return; }   // chosen: it moves
    if (!draft) setWords('');                                                           // a new one, empty —
    setDraft({ x, y });                                                                 // tapped again, it moves
  };
  const pick = (id: string) => {
    if (id === '__draft') return;
    const p = pins.find(q => q.id === id && q.id !== chosen);                          // tapped again: let go
    setMove(null); setDraft(null); setChosen(p?.id ?? null); setWords(p?.note ?? '');
  };
  const done = () => { setMove(null); setDraft(null); setChosen(null); setWords(''); };
  const save = () => {
    const note = words.trim();
    if (!note || !onPins) return;
    if (draft) onPins([...pins, { id: uid(), x: draft.x, y: draft.y, note }]);
    else if (on) onPins(pins.map(p => (p.id === on.id ? { ...p, ...move, note } : p)));
    done();
  };

  const shown: Pin[] = pins.map((p, i) => ({ id: p.id, xPct: p.id===chosen && move ? move.x : p.x, yPct: p.id===chosen && move ? move.y : p.y, color: 'var(--danger)', label: p.note, n: i + 1, active: p.id === chosen }));
  if (draft) shown.push({ id: '__draft', xPct: draft.x, yPct: draft.y, color: 'var(--brand)', n, active: true });
  const open = !!onPins && (!!draft || !!on);

  return (
    <>
      <PinImage src={src} pins={shown} alt="Evidence" readOnly={!onPins} onPlace={place} onPinTap={pick} />
      {open ? (
        <div className="evm-box">
          <label className="evm-l" htmlFor="evm-words"><span className={'evm-n' + (draft ? ' is-new' : '')}>{n}</span>{general ? 'What should someone notice here?' : 'What’s wrong here?'}</label>
          <textarea id="evm-words" className="text-area" rows={2} autoFocus value={words} maxLength={300}
            placeholder="e.g. Guard bolt missing" onChange={e => setWords(e.target.value)} />
          <span className="evm-acts">
            <button type="button" className="btn btn-primary btn-sm" disabled={!words.trim()} onClick={save}>Save</button>
            {on && <button type="button" className="btn btn-ghost btn-sm evm-del" onClick={() => { onPins?.(pins.filter(p => p.id !== on.id)); done(); }}>Delete</button>}
            <button type="button" className="btn btn-ghost btn-sm" onClick={done}>Cancel</button>
            <span className="evm-hint">{on ? 'Tap the picture to move it there.' : 'Wrong spot? Tap the picture again.'}</span>
          </span>
        </div>
      ) : onPins && <p className="evm-say">{pins.length ? 'Tap a mark to change it — or the picture to mark another spot.' : general ? 'Tap a spot on the photo to add a note.' : 'Tap the picture where the problem is.'}</p>}
      {pins.length > 0 && (
        <ol className="evm-list" aria-label="Marked on the picture">
          {pins.map((p, i) => (
            <li key={p.id}>
              <button type="button" className={p.id === chosen ? 'on' : ''} onClick={() => pick(p.id)}>
                <span className="evm-n">{i + 1}</span><span>{p.note}</span>
              </button>
            </li>
          ))}
        </ol>
      )}
    </>
  );
}
