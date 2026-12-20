/* Studies — one use of a tool, on its own, on a line, on a job. See
 * lib/study.ts. */
import type { ID } from '../types';
import type { ToolStudy } from '../lib/study';
import { placementNote, type MethodPlacement } from '../lib/methodPlacement';
import { now } from '../lib/ids';
import { getDB, signalWrite } from './core';
import { recordTombstones, restoreRows, type Restore } from './sync';

const live = (s: ToolStudy) => !s.deletedAt;
/* MY TEMPLATES (lib/templates, docs/CONSULTANT-WORKSPACE.md C5) are the consultant's own, never a customer's record: on no line and in no
   project, so a line's and a project's readers never find one, and the one reader of every study leaves them out — every list, count,
   report, search, the Story and Luna read through it. listTemplates is the one door to them. */
const notTemplate = (s: ToolStudy) => !s.facts?.template;
const newestFirst = (a: ToolStudy, b: ToolStudy) => b.startedAt - a.startedAt;

/** A content edit creates a new report version; saving or downloading a PDF does not. */
function stampTalkDocuments(previous:ToolStudy | undefined,next:ToolStudy,at:number):ToolStudy {
  if(next.tool!=='talk' || !previous || !next.facts.turns)return next;
  const before=new Map((previous.facts.turns ?? []).map(t=>[t.id,t]));
  return {...next,facts:{...next.facts,turns:next.facts.turns.map(t=>{
    const old=before.get(t.id);
    if(!old)return t;
    if(JSON.stringify(old.doc)===JSON.stringify(t.doc))return old.docUpdatedAt!==undefined && (t.docUpdatedAt ?? -Infinity)<old.docUpdatedAt ? {...t,docUpdatedAt:old.docUpdatedAt} : t;
    if(t.doc){
      const last=Math.max(...(previous.facts.turns ?? []).filter(x=>x.doc?.kind===t.doc?.kind).map(x=>x.docUpdatedAt ?? x.at),0);
      return {...t,docUpdatedAt:Math.max(at,last+1)};
    }
    const {docUpdatedAt:_at,...rest}=t;void _at;return rest;
  })}};
}

/** A job's studies — the evidence attached to it. */
export async function listStudies(projectId: string): Promise<ToolStudy[]> {
  return (await (await getDB()).getAllFromIndex('studies', 'by_project', projectId)).filter(live).sort(newestFirst);
}

/** A line's studies, whether or not they are attached to a job. */
export async function listStudiesForLine(workspaceId: string): Promise<ToolStudy[]> {
  return (await (await getDB()).getAllFromIndex('studies', 'by_workspace', workspaceId)).filter(live).sort(newestFirst);
}

/** Every study on this device — a tool's page lists them across lines and
 *  jobs, the maker's unfiled ones first. */
export async function listAllStudies(): Promise<ToolStudy[]> {
  return (await (await getDB()).getAll('studies')).filter(s => live(s) && notTemplate(s)).sort(newestFirst);
}

/** MY TEMPLATES — the consultant's own starting points (lib/templates), newest first. */
export async function listTemplates(): Promise<ToolStudy[]> {
  return (await (await getDB()).getAll('studies')).filter(s => live(s) && !notTemplate(s)).sort((a, b) => b.updatedAt - a.updatedAt);
}

export async function getStudy(id: ID): Promise<ToolStudy | undefined> {
  const s = await (await getDB()).get('studies', id);
  return s && live(s) ? s : undefined;
}

export interface StudyWriteChecks {
  lineOwners?: ReadonlyMap<ID, string>;
  guards?: ReadonlyMap<ID, (row: ToolStudy | undefined) => void>;
}

function studyWrite(db: Awaited<ReturnType<typeof getDB>>, checks?: StudyWriteChecks, placement = false) {
  const stores: ('studies' | 'workspaces' | 'test_items')[] = ['studies'];
  if (checks?.lineOwners?.size) stores.push('workspaces');
  if (placement) stores.push('test_items');
  return db.transaction(stores, 'readwrite');
}

// Read only named dependencies, under the same lock as the write.
async function checkStudyInputs(tx: ReturnType<typeof studyWrite>, checks: StudyWriteChecks) {
  if (checks.guards?.size) {
    const studies = tx.objectStore('studies');
    const guards = [...checks.guards];
    const rows = await Promise.all(guards.map(([key]) => studies.get(key)));
    guards.forEach(([, check], i) => check(rows[i]));
  }
  if (checks.lineOwners?.size) {
    const lines = tx.objectStore('workspaces');
    for (const [lineId, expected] of checks.lineOwners) {
      const line = await lines.get(lineId);
      if (!line || line.archived || (line.clientName?.trim() ?? '') !== expected)
        throw new Error('Source access changed. Reopen the dashboard and try again.');
    }
  }
}

export async function putStudy(s: ToolStudy, phase?: MethodPlacement, checks?: StudyWriteChecks): Promise<void> {
  const db = await getDB();
  const scoped = phase && typeof phase === 'object' && phase.projectId === s.projectId && phase;
  const tx = studyWrite(db, checks, !!scoped);
  if (checks?.guards?.size || checks?.lineOwners?.size) await checkStudyInputs(tx, checks);
  const store = tx.objectStore('studies');
  const previous = await store.get(s.id), at = now();
  await store.put({ ...stampTalkDocuments(previous, s, at), updatedAt: at });
  if (scoped) await tx.objectStore('test_items').put(placementNote(scoped, 'study', s.id, at));
  await tx.done;
  signalWrite();
}

/** Read, change and write in one transaction, so a reading typed while
 *  another lands is not lost between the read and the write. A related
 *  change (e.g. the chat holding a dashboard's attachments) commits with it. */
export async function patchStudy(id: ID, patch: Partial<ToolStudy> | ((cur: ToolStudy) => Partial<ToolStudy>),
  related?: StudyWriteChecks & { id: ID; patch: (cur: ToolStudy) => Partial<ToolStudy> }): Promise<void> {
  const db = await getDB();
  const tx = studyWrite(db, related);
  const studies = tx.objectStore('studies');
  const cur = await studies.get(id);
  if (!cur || cur.deletedAt) { await tx.done; return; }
  const p = typeof patch === 'function' ? patch(cur) : patch;
  const at=now();
  let next = {...cur,...p};
  let secondary: ToolStudy | undefined;
  if (related) {
    await checkStudyInputs(tx, related);
    const other = related.id === id ? next : await studies.get(related.id);
    if (!other || other.deletedAt) throw new Error('The related conversation is no longer available.');
    const changed = {...other,...related.patch(other)};
    if (related.id === id) next = changed;
    else secondary = {...stampTalkDocuments(other, changed, at), updatedAt:at};
  }
  const primary = {...stampTalkDocuments(cur,next,at),updatedAt:at};
  try {
    if (secondary) await studies.put(secondary);
    await studies.put(primary);
    await tx.done;
  } catch (error) {
    // A synchronous clone failure on the second put must abort the first.
    try { tx.abort(); } catch { /* already aborted */ }
    await tx.done.catch(() => {});
    throw error;
  }
  signalWrite();
}

/** Publish the chart and its link together. A second tab making this diagram sees the first live chart. */
export async function makeTalkDiagram(diagram: ToolStudy): Promise<boolean> {
  const source = diagram.facts.fromTalk;
  if (!source) return false;
  const tx = (await getDB()).transaction('studies', 'readwrite');
  const talk = await tx.store.get(source.talk);
  const linked = talk?.facts.made && await tx.store.get(talk.facts.made.id);
  if (!talk || !live(talk) || talk.tool !== 'talk' || (linked && live(linked))) {
    await tx.done;
    return false;
  }
  const at = now();
  await tx.store.add({...diagram, updatedAt: at});
  await tx.store.put({...talk, facts: {...talk.facts, made: {id: diagram.id, at: source.at}}, updatedAt: at});
  await tx.done;
  signalWrite();
  return true;
}

/** Undo this particular chart. A later chart linked to the same talk keeps its link. */
export async function undoTalkDiagram(talkId: ID, chartId: ID): Promise<void> {
  const tx = (await getDB()).transaction(['studies', 'tombstones'], 'readwrite');
  const studies = tx.objectStore('studies');
  const [talk, chart] = await Promise.all([studies.get(talkId), studies.get(chartId)]);
  if (chart && chart.facts.fromTalk?.talk !== talkId) { await tx.done; return; }
  const at = now();
  if (chart) {
    await studies.delete(chartId);
    await tx.objectStore('tombstones').put({id: chartId, kind: 'studies', deletedAt: at});
  }
  const linked = talk?.facts.made?.id === chartId && !talk.deletedAt;
  if (talk && linked) {
    const {made, ...facts} = talk.facts;
    void made;
    await studies.put({...talk, facts, updatedAt: at});
  }
  await tx.done;
  if (chart || linked) signalWrite();
}

/** Deleted with an undo. On a job, deleting is the owner's (can.remove): the
 *  cloud keeps a study's deleted_at for anyone else (STUDIES.sql). */
export async function deleteStudy(id: ID): Promise<Restore> {
  const db = await getDB();
  const row = await db.get('studies', id);
  await db.delete('studies', id);
  await recordTombstones('studies', [id]);
  signalWrite();
  return async () => { if (row) await restoreRows('studies', [row]); };
}

/** A line standard's studies go where it goes: attached to a job with it, or
 *  taken off the job with it — so the work balance is the job's evidence
 *  exactly while its standard is the job's. */
export async function followStandard(standardId: ID, projectId: string): Promise<void> {
  const db = await getDB();
  const tx = db.transaction('studies', 'readwrite');
  const mine = (await tx.store.getAll()).filter(s => s.standardId === standardId && (s.projectId ?? '') !== projectId);
  for (const s of mine) {
    const { projectId: _was, ...rest } = s;
    void _was;
    await tx.store.put({ ...rest, ...(projectId ? { projectId } : {}), updatedAt: now() });
  }
  await tx.done;
  if (mine.length) signalWrite();
}
