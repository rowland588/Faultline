/* END, CONFIRMED (10 December 2026, the UI review): End sits apart from the other voice buttons and asks once — the first tap
 * says "Tap again to end", a second within four seconds ends; left alone it goes back to End. Escape still ends at once. */
import { useEffect, useState } from 'react';

export function useConfirmEnd(onEnd: () => void, ms = 4000): { armed: boolean; press: () => void; label: string } {
  const [armed, setArmed] = useState(false);
  useEffect(() => {
    if (!armed) return;
    const t = setTimeout(() => setArmed(false), ms);
    return () => clearTimeout(t);
  }, [armed, ms]);
  return {
    armed,
    label: armed ? 'Tap again to end' : 'End',
    press: () => { if (armed) { setArmed(false); onEnd(); } else setArmed(true); },
  };
}

/** The last words Luna heard, kept on screen after listening stops, so the person can see what she took down. */
export function useLastHeard(heard: string): string {
  const [last, setLast] = useState('');
  useEffect(() => { const w = heard.trim(); if (w) setLast(w); }, [heard]);
  return last;
}
