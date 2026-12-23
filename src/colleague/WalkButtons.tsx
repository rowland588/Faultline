/* THE TWO BUTTONS A WALK NEEDS (10 December 2026 — Rowland: "I expected to see a button for line walk, full conversational mode,
 * and continue from where I left off").
 *
 * Start walk is always there, on a brand-new customer with no lines too: it opens a note and Luna's voice, and asks where you
 * are. Continue walk names the place and when, and opens that note in voice. New chat is beside the chat search. Typed notes and line walks start from Notes in the sidebar. */

import './walkHome.css';
import { useMemo } from 'react';
import { Icon } from '../ui/Icon';
import type { ToolStudy } from '../lib/study';
import { useClientScope, type ClientScope } from '../lib/activeClient';
import { customerKey } from '../lib/customers';
import { currentThread, factsOfConversation } from './conversation';
import { customerOfChat, customerOfFolder, folderIdOf, standingOfNamed, type LunaFolderFacts } from './lunaFolder';
import { continueLabel, type WalkRef } from './walks';

// Access to personal work does not make it a customer's history. Only an
// explicit project selection may bring its unassigned chats into that view.
export function customerHistory(all: ToolStudy[] | null, cs: ClientScope & {ready:boolean}, project?:string): ToolStudy[] {
  if (!cs.ready) return [];
  const ac = { client: cs.client, archived: new Set(cs.archived.map(c => customerKey(c.name))), clients: cs.clients };
  return (all ?? []).filter(s => {
    const name = customerOfChat(s,cs.lineClient);
    if (cs.filtering && !cs.client && (name || cs.projectClients(s.projectId).length)) return false;
    if (project && folderIdOf(s) !== project) return false;
    const line = currentThread(factsOfConversation(s).threads ?? [])?.scope.lineId;
    const owner = line && cs.lineClient(line);
    if (owner && ((cs.filtering&&!cs.client) || ac.archived.has(customerKey(owner)) || (ac.client && customerKey(owner) !== customerKey(ac.client)))) return false;
    if (!name && ac.client) return !!project;
    return standingOfNamed(name,ac,customerKey).in;
  });
}

/** A link may already name the next customer's chat when another tab's storage event
 * arrives. Only keep a link we can identify in the drawer, including its project. */
interface DrawerScope {
  openId?: string; viewer?: string; cs: ClientScope & { ready: boolean };
  all: ToolStudy[] | null; folders: ToolStudy[] | null;
}
export function incomingChat(id: string, next: string, state: DrawerScope): ToolStudy | undefined {
  if (!next || id === state.openId) return;
  return visibleChat(id,{...state,cs:{...state.cs,client:next}});
}

// Restore a conversation's project only in its own active customer or personal context.
export function visibleChat(id: string, state: DrawerScope): ToolStudy | undefined {
  const {viewer,cs,all,folders}=state;
  const next=cs.client;
  if (!id || !viewer || (next && !cs.clients.includes(next))) return;
  const visible = (s: ToolStudy) => !s.deletedAt && (!s.ownerId || s.ownerId === viewer);
  const chat = all?.find(s => s.id === id);
  if (!chat || !visible(chat) || (chat.facts as { archivedChat?: boolean }).archivedChat) return;
  if (!customerHistory([chat], { ...cs, client: next, filtering: true, all: false }).length) return;
  const project = folderIdOf(chat);
  if (project) {
    const folder = folders?.find(s => s.id === project);
    if (!folder || !visible(folder) || (folder.facts as {archivedChat?:boolean}).archivedChat ||
        (folder.facts as LunaFolderFacts).projectArchivedAt ||
        customerKey(customerOfFolder(folder)) !== customerKey(next)) return;
  }
  return chat;
}

export function useConversationsInHand(all: ToolStudy[] | null, project?:string): ToolStudy[] {
  const cs = useClientScope();
  return useMemo(() => customerHistory(all,cs,project), [all,cs,project]);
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
      <button type="button" className="walk-home-start" data-walk-start aria-label={startLabel==='Walk notes'?'Start line walk notes':undefined} onClick={onStart}>
        <Icon name="wave" size="1.4em" /><span><b>{startLabel}</b></span>
      </button>
      {last && (
        <button type="button" className="walk-home-continue" data-walk-continue-last onClick={() => onContinue(last)}>
          <Icon name="wave" size="1.2em" /><span>{continueLabel(last)}</span>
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
