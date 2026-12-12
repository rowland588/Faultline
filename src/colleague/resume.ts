/* CARRY ON WHERE WE LEFT OFF (10 December — Rowland: "voice when really I'm working in a chat interface, continue conversations").
 * Said into a NEW conversation beside a page — "continue", "carry on", "where were we", "pick up where we left off" — it opens the last
 * conversation about the line or project on the screen (else the last one at all), so the voice lens never starts from nothing.
 * Said inside a conversation it is an ordinary turn (Luna may have asked "shall I continue?"), so the caller only asks this of a new one.
 * Walks are the Notes page's ("continue our walk in U3") and notes are left to it. Pure: no storage, no clock. */
import type { ToolStudy } from '../lib/study';
import type { ThreadScope } from '../capabilities/types';

const RESUME = /^(?:(?:ok(?:ay)?|right|so|hey)[,\s]+)?(?:luna[,\s]+)?(?:(?:can|could) (?:you|we) |let'?s |lets |please )?(?:continue|carry on|keep going|resume|pick (?:it |this |that )?(?:back )?up|pick up where we left(?: it| off)?|where were we|where did we (?:get to|leave it|leave off)|back to (?:where we were|our (?:chat|conversation))|continue (?:where we left off|from where we (?:were|left off)|(?:the |our |my )?(?:last )?(?:chat|conversation|discussion))|carry on (?:where we left off|from where we (?:were|left off)|(?:the |our |my )?(?:last )?(?:chat|conversation)))(?:[,\s]+(?:please|luna))*[.!?]*$/i;

/** True when the words only ask to carry on — never "continue the SMED study", never a walk. */
export function resumeIntent(words: string): boolean {
  const w = words.trim();
  if (!w || /\bwalk/i.test(w)) return false;
  return RESUME.test(w);
}

type Convo = Pick<ToolStudy, 'id' | 'updatedAt' | 'deletedAt' | 'facts'>;
type Facts = { archivedChat?: boolean; note?: boolean; turns?: unknown[]; threads?: { scope?: ThreadScope }[] };

/** The conversation to carry on: the newest with turns about this line or project, else the newest with turns at all — never a note
 *  (a walk), never one put away, never the one in hand. onScreen says whether it was about the page beside her. */
export function pickResume(all: readonly Convo[], here: { lineId?: string; projectId?: string }, notId?: string): { id: string; onScreen: boolean } | undefined {
  const live = all.filter(c => !c.deletedAt && c.id !== notId).filter(c => {
    const f = c.facts as Facts;
    return f && !f.note && !f.archivedChat && (f.turns?.length ?? 0) > 0;
  }).sort((a, b) => b.updatedAt - a.updatedAt);
  const about = (c: Convo) => ((c.facts as Facts).threads ?? []).some(t => (here.lineId && t.scope?.lineId === here.lineId) || (here.projectId && t.scope?.projectId === here.projectId));
  if (here.lineId || here.projectId) {
    const mine = live.find(about);
    if (mine) return { id: mine.id, onScreen: true };
  }
  return live[0] ? { id: live[0].id, onScreen: false } : undefined;
}
