/* "CONTINUE: <LAST CONVERSATION>" ON A NEW, EMPTY CHAT (10 December — Rowland: voice and manual the same, a conversation carried on). The same
 * resume the words "continue" and "where were we" run (colleague/resume): the newest conversation about the line or project on the screen,
 * else the newest of all — never a walk or a note. One tap and it is open, and Luna's voice goes on in it if it was on. */
import './continueChip.css';
import { Icon } from '../ui/Icon';
import type { ToolStudy } from '../lib/study';
import { conversationTitle, factsOfConversation } from './conversation';
import { pickResume } from './resume';

export interface LastChat { id: string; title: string; onScreen: boolean }

/** The conversation a new chat offers to carry on, with its name; undefined when there is none. Pure. */
export function lastChatOf(all: readonly ToolStudy[] | null | undefined, here: { lineId?: string; projectId?: string }, notId?: string): LastChat | undefined {
  const list = all ?? [];
  const pick = pickResume(list, here, notId);
  const study = pick && list.find(s => s.id === pick.id);
  if (!pick || !study) return undefined;
  const title = conversationTitle(factsOfConversation(study), '').trim();
  return title ? { id: pick.id, title, onScreen: pick.onScreen } : undefined;
}

export function ContinueChip({ chat, onContinue }: { chat: LastChat; onContinue: () => void }) {
  return (
    <button type="button" className="btn continue-chip" data-continue-chat={chat.id} onClick={onContinue} title="Open this conversation and carry on where you left off">
      <Icon name="spark" size="1.2em" />
      <span><small>{chat.onScreen ? 'Last chat about this page' : 'Pick up where you left off'}</small><b>Continue: {chat.title}</b></span>
    </button>
  );
}
