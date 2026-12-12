/* THE TWO BUTTONS A WALK NEEDS (10 December 2026 — Rowland: "I expected to see a button for line walk, full conversational mode,
 * and continue from where I left off").
 *
 * Start walk is always there, on a brand-new customer with no lines too: it opens a note and Luna's voice, and asks where you
 * are. Continue walk names the place and when, and opens that note in voice. New chat is beside the chat search. Typed notes and line walks start from Notes in the sidebar. */

import './walkHome.css';
import { useMemo } from 'react';
import { Icon } from '../ui/Icon';
import type { ToolStudy } from '../lib/study';
import { useClientScope } from '../lib/activeClient';
import { customerKey } from '../lib/customers';
import { customerOfChat, standingOfNamed } from './lunaFolder';
import { continueLabel, walksIn, type WalkRef } from './walks';

/** The walks in the customer in hand, the newest first. The same filter the drawer lists chats under. */
export function useConversationsInHand(all: ToolStudy[] | null): ToolStudy[] {
  const cs = useClientScope();
  return useMemo(() => {
    if (!cs.ready) return [];
    const ac = { client: cs.filtering ? cs.client : '', archived: new Set(cs.archived.map(c => customerKey(c.name))), clients: cs.clients };
    return (all ?? []).filter(s => standingOfNamed(customerOfChat(s, cs.lineClient), ac, customerKey).in);
  }, [all, cs.ready, cs.filtering, cs.client, cs.archived, cs.clients, cs.lineClient]);
}

export function useWalks(all: ToolStudy[] | null): WalkRef[] {
  const mine = useConversationsInHand(all);
  return useMemo(() => walksIn(mine), [mine]);
}

export function WalkButtons({ last, onStart, onContinue, startLabel = 'Start walk', onFullScreen }: {
  last?: WalkRef;
  onStart: () => void;
  onContinue: (w: WalkRef) => void;
  startLabel?: string;
  /** The same walk in Conversation mode, full screen (10 December). Absent where she is full screen already. */
  onFullScreen?: () => void;
}) {
  return (
    <div className="walk-home" role="group" aria-label="Walk">
      <button type="button" className="btn btn-primary walk-home-start" data-walk-start onClick={onStart}>
        <Icon name="wave" size="1.4em" /><span><b>{startLabel}</b><small>Talk with Luna as you go</small></span>
      </button>
      {last && (
        <button type="button" className="btn walk-home-continue" data-walk-continue-last onClick={() => onContinue(last)}>
          <Icon name="spark" size="1.2em" /><span>{continueLabel(last)}</span>
        </button>
      )}
      {onFullScreen && (
        <button type="button" className="btn walk-home-full" data-walk-full onClick={onFullScreen}>
          <Icon name="wave" size="1.1em" /><span>Walk full screen</span>
        </button>
      )}
    </div>
  );
}
