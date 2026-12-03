/* AI availability on this device. Older devices store the same on/off preference. */
import { useEffect, useState } from 'react';

const KEY = 'faultline.aiMode';
const EVENT = 'faultline-ai-mode';
let choiceForThisVisit: boolean | undefined;

export function aiModeOn(): boolean {
  if (choiceForThisVisit !== undefined) return choiceForThisVisit;
  try { return localStorage.getItem(KEY) !== 'off'; } catch { return true; }
}

export function setAiMode(on: boolean): void {
  try {
    localStorage.setItem(KEY, on ? 'on' : 'off');
    choiceForThisVisit = undefined;
  } catch {
    choiceForThisVisit = on;
  }
  window.dispatchEvent(new Event(EVENT));
}

export function useAiMode(): boolean {
  const [on, setOn] = useState(aiModeOn);
  useEffect(() => {
    const read = () => setOn(aiModeOn());
    window.addEventListener(EVENT, read);
    window.addEventListener('storage', read);
    return () => { window.removeEventListener(EVENT, read); window.removeEventListener('storage', read); };
  }, []);
  return on;
}

/** A small device setting of AI Mode's (Speak replies, Conversation) — on or off, kept on this device. */
export function useDeviceFlag(key: string, start = false): [boolean, (on: boolean) => void] {
  const read = () => { try { const v = localStorage.getItem(key); return v === null ? start : v === 'on'; } catch { return start; } };
  const [on, setOn] = useState(read);
  const set = (v: boolean) => { try { localStorage.setItem(key, v ? 'on' : 'off'); } catch { /* kept for this visit */ } setOn(v); };
  return [on, set];
}
