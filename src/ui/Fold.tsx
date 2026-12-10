/* A CARD THAT FOLDS — its title and one line saying what is inside, always;
 * the rest when you want it.
 *
 * Rowland: "The project dashboard is very busy, hard to see, nothing
 * collapses." Every card on the Overview was open all the time, and the plan
 * alone ran to forty rows on a job with sixteen programs. Folded, a card is
 * still an answer — "2 at Commission · 1 at Install", "19 of 25 done" — so
 * closing it never hides what the job is doing, only the detail.
 *
 * Which cards are open is remembered on this device, per card rather than per
 * job: somebody who closes the plan wants it closed on every job. A
 * convenience, never something that has to survive — see CLAUDE.md on
 * browser storage. The customer report is not affected: it prints everything. */
import { useEffect, useState, type MouseEvent, type ReactNode } from 'react';

const KEY = 'faultline.fold.';

/* ON A PHONE EVERY CARD STARTS SHUT. Rowland: "on the laptop it's fine …
   on the phone it's too much information, I can't see anything." Shut, the
   Overview is the verdict and one line per card — the whole job on one
   screen — and a tap opens the one you want. Once somebody has opened or
   shut a card, that choice wins, on that device. */
const phone = (): boolean => {
  try { return window.matchMedia('(max-width: 640px)').matches; } catch { return false; }
};

const store = (): Storage | null => {
  try { return localStorage; } catch { return null; }
};

function read(id: string, start: boolean): boolean {
  try {
    const v = store()?.getItem(KEY + id);
    return v == null ? start : v === '1';
  } catch { return start; }
}

/** OPEN A FOLD ON THIS PAGE, AND BRING IT INTO VIEW — for a door on the same page whose answer sits inside a shut fold (the four
 *  questions' cards on a line, 15 November). The same stored choice a tap makes. */
export const FOLD_OPEN = 'faultline:fold-open';
export function showFold(id: string): void {
  openFold(id);
  try { window.dispatchEvent(new CustomEvent(FOLD_OPEN, { detail: id })); } catch { /* fine */ }
  window.setTimeout(() => document.querySelector(`[data-fold="${id}"]`)?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 60);
}

/** Open a card before arriving at it — the same stored choice a tap makes.
 *  For a door that lands on one card of another page. */
export function openFold(id: string): void {
  try { store()?.setItem(KEY + id, '1'); } catch { /* fine */ }
}

export function Fold({ id, title, says, start = true, need = false, children }: {
  id: string;
  /** Its name — words, or a span carrying a page's own heading class (a method's section). */
  title: ReactNode;
  /** What the card would tell you if you opened it, in one line. */
  says?: ReactNode;
  /** Open the first time, before anybody has chosen. */
  start?: boolean;
  /** The next thing to do is inside — open even on a phone, until somebody
   *  chooses. A new project's Lines card, the one its Create button sent you
   *  to, was shut on a phone with "none yet" on it. */
  need?: boolean;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(() => read(id, need || (start && !phone())));
  useEffect(() => {
    const on = (e: Event) => { if ((e as CustomEvent<string>).detail === id) setOpen(true); };
    window.addEventListener(FOLD_OPEN, on);
    return () => window.removeEventListener(FOLD_OPEN, on);
  }, [id]);
  const toggle = () => setOpen(o => {
    try { store()?.setItem(KEY + id, o ? '0' : '1'); } catch { /* fine */ }
    return !o;
  });
  /* 19 November — the title, its one line, then the chevron at the row's end, as the analysis's own fold has them; the whole row
     opens it (the button stays the control a keyboard and a reader use). A link or control inside the line keeps its own press. */
  const rowPress = (e: MouseEvent) => { if (!(e.target as Element).closest('button, a, input, select, textarea, label')) toggle(); };
  return (
    <section className={'fold' + (open ? ' is-open' : '')} data-fold={id}>
      <div className="fold-h" onClick={rowPress}>
        <button type="button" className="fold-toggle" aria-expanded={open} onClick={toggle}>
          <span className="fold-t">{title}</span>
        </button>
        {says != null && <span className="fold-s">{says}</span>}
        <span className="fold-chev" aria-hidden />
      </div>
      {open && <div className="fold-b">{children}</div>}
    </section>
  );
}
