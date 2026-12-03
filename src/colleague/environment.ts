/* Luna owns the product home even when AI is paused on this device. */
import type { Route } from '../state/useRoute';

/** Is this route the Luna product shell — no factory rail or scope tabs (docs/DIRECTION.md 23 November)? */
export function isEnvRoute(r: Pick<Route, 'name' | 'query'>, aiOn: boolean): boolean {
  if (r.name === 'home') return r.query.get('present') !== '1';
  if (r.name === 'ai' || r.name === 'aiConversation') return true;
  return aiOn && (r.name === 'aiPresent' || r.name === 'aiUsage' || r.name === 'aiExam' || r.name === 'today');
}

/* ---- A page shown AS THE WORK beside Luna (kept for conversation-made charts/results; Everything destinations navigate instead) */
const SHOW = 'lunar-show-work';
export const showInEnvironment = (href: string, label: string): void => { window.dispatchEvent(new CustomEvent(SHOW, { detail: { href, label } })); };
export const onShowInEnvironment = (f: (w: { href: string; label: string }) => void): (() => void) => {
  const h = (e: Event) => f((e as CustomEvent<{ href: string; label: string }>).detail);
  window.addEventListener(SHOW, h); return () => window.removeEventListener(SHOW, h);
};

/* ---- Everything, opened from anywhere (⌘. , Settings, a command — not on the first screen, 24 November) */
const OPEN = 'lunar-everything';
export const openEverything = (): void => { window.dispatchEvent(new Event(OPEN)); };
export const onEverything = (f: () => void): (() => void) => { window.addEventListener(OPEN, f); return () => window.removeEventListener(OPEN, f); };

/* ---- Conversations, one click (24 November — ChatGPT ☰ left drawer; the env bar’s hamburger, never buried in ⋯) */
const CHATS = 'lunar-chats';
export const openChats = (): void => { window.dispatchEvent(new Event(CHATS)); };
export const onChats = (f: () => void): (() => void) => { window.addEventListener(CHATS, f); return () => window.removeEventListener(CHATS, f); };
