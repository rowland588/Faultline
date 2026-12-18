import { isOutcomeNote } from '../lib/actionOutcomeScope';
import { withActionSources } from '../lib/actionSources';
/* Testing — the machines, the tests, and what hangs off a test. */
import type { ID } from '../types';
import type { Asset, Test, TestItem } from '../lib/testing';
import type { ProvingTest } from '../lib/programs';
import { fileType } from '../lib/machineFileType';
import { now, uid } from '../lib/ids';
import { getDB, signalWrite } from './core';
import { recordTombstones, restoreRows, type Restore } from './sync';
import { getBlob, putBlob } from './blobs';
import { deleteProgram, followPart, followTest, forgetTest } from './programs';

import { isoDay } from '../lib/weeks';
/* ---------- UNDO ----------
 * Every delete below hands back how to take it back: the rows as they were
 * and the photos they pointed at, kept in memory for the few seconds the
 * Undo is on screen. Nothing is written unless Undo is pressed. */
async function keepBlobs(keys: string[]): Promise<Map<string, Blob>> {
  const out = new Map<string, Blob>();
  for (const k of keys) { const b = await getBlob(k); if (b) out.set(k, b); }
  return out;
}
async function putBlobsBack(blobs: Map<string, Blob>): Promise<void> {
  for (const [k, b] of blobs) await putBlob(k, b);
}

/* ---------- the machines ----------
   The store is still called commission_assets: it is already on every device
   and in the cloud, and renaming a table nobody sees would cost a migration for
   no gain. */

export async function listAssets(projectId: string): Promise<Asset[]> {
  const all = await (await getDB()).getAllFromIndex('commission_assets', 'by_project', projectId);
  return all.filter(a => !a.deletedAt).sort((a, b) => a.sort - b.sort || a.name.localeCompare(b.name));
}

/** Every machine on the device, on every line and job (lib/lineRecords). */
export async function listAllAssets(): Promise<Asset[]> {
  return (await (await getDB()).getAll('commission_assets')).filter(a => !a.deletedAt);
}

export async function putAsset(a: Asset): Promise<void> {
  await (await getDB()).put('commission_assets', { ...a, updatedAt: now() });
  signalWrite();
}

// Keep the originals and their references in the same transaction. In
// particular, a file picker that closes late must not revive a removed asset.
export async function attachMachineFiles(asset: Asset, files: File[]) {
  if (!files.length) return;
  const savedAt = now();
  const entries = files.map(file => {
    const mime = fileType(file.name);
    if (!mime || !file.size) throw Error('Choose a video, photo or document with content.');
    if (file.size > 50 * 1024 * 1024) throw Error('Choose files up to 50 MB each or shorten the video.');
    const doc = {id:uid(),name:file.name,blobKey:'doc-'+uid(),mime,bytes:file.size,savedAt};
    return {doc, blob:file.slice(0,file.size,mime)};
  });
  const db = await getDB();
  const tx = db.transaction(['commission_assets','media'], 'readwrite');
  const assets = tx.objectStore('commission_assets');
  const current = await assets.get(asset.id);
  if (!current || current.deletedAt || current.mergedInto || current.replacedBy ||
      current.projectId !== asset.projectId || current.workspaceId !== asset.workspaceId || current.name !== asset.name) {
    await tx.done;
    throw Error('The machine has changed. Reopen it to attach files.');
  }
  const docs = [...(current.docs ?? []), ...entries.map(e => e.doc)];
  await Promise.all([tx.done, assets.put({...current,docs,updatedAt:now()}),
    ...entries.map(e => tx.objectStore('media').put(e.blob,e.doc.blobKey))]);
  signalWrite();
}

export async function setMachineFileMarks(asset:Asset, fileId:string, pins:import('../types').MediaPin[]) {
  const tx=(await getDB()).transaction('commission_assets','readwrite');
  const row=await tx.store.get(asset.id);
  if (!row || row.deletedAt || row.mergedInto || row.replacedBy || row.workspaceId!==asset.workspaceId ||
      row.projectId!==asset.projectId || !row.docs?.some(d=>d.id===fileId && d.mime.startsWith('image/'))) {
    await tx.done;
    throw Error('Reopen the machine before editing the photo.');
  }
  await tx.store.put({...row,docs:row.docs.map(d=>d.id===fileId?{...d,pins}:d),updatedAt:now()});
  await tx.done;
  signalWrite();
}

/** Remove a machine. Its tests stay: a test that happened, happened, and losing
 *  the record of it because somebody tidied up the machine list would be the
 *  worst possible trade. They simply stop naming a machine. */
export async function deleteAsset(id: ID, projectId: string): Promise<Restore> {
  const db = await getDB();
  const asset = await db.get('commission_assets', id);
  const tests = (await db.getAllFromIndex('tests', 'by_project', projectId)).filter(t => t.assetId === id);
  const blobs = await keepBlobs(blobKeysOf(asset));
  const tx = db.transaction(['commission_assets', 'tests', 'media'], 'readwrite');
  await tx.objectStore('commission_assets').delete(id);
  const t = now();
  for (const test of tests) await tx.objectStore('tests').put({ ...test, assetId: undefined, updatedAt: t });
  for (const k of blobKeysOf(asset)) await tx.objectStore('media').delete(k);
  await tx.done;
  await recordTombstones('commission_assets', [id]);
  signalWrite();
  return async () => {
    if (asset) await restoreRows('commission_assets', [asset]);
    await putBlobsBack(blobs);
    /* Its tests name it again — patched, so anything else typed on them in
       the seconds between stays. */
    for (const t of tests) await patchTest(t.id, { assetId: id });
  };
}

/* ---------- the tests ---------- */

export async function listTests(projectId: string): Promise<Test[]> {
  const all = await (await getDB()).getAllFromIndex('tests', 'by_project', projectId);
  return all.filter(t => !t.deletedAt);
}

/** Every test that proves a program, on whichever job (Test.programId) —
 *  how a line's program was proved, read on its line (lib/programsReport
 *  proofOf). */
/** Every test on the device, on every project — what was done to a machine,
 *  whichever project did it (lib/lineMachine). */
export async function listAllTests(): Promise<Test[]> {
  return (await (await getDB()).getAll('tests')).filter(t => !t.deletedAt);
}

export async function listProvingTests(): Promise<Test[]> {
  return (await (await getDB()).getAll('tests')).filter(t => !t.deletedAt && !!t.programId);
}

export async function putTest(t: Test): Promise<void> {
  const db = await getDB();
  /* As it was, when it proves a program — so an edit is told from a new pass. */
  const before = await db.get('tests', t.id);
  await db.put('tests', { ...t, sources:withActionSources(before?.sources,t.sources ?? []), updatedAt: now() });
  signalWrite();
  await followTest(t, before);
}

/* A PATCH READS THE ROW IT CHANGES. Every write on the test screen used to be
 * `put({ ...test, ...patch })` with `test` from the render that drew the
 * button — so tapping Photo blurred the result box (one write), the camera
 * came back five seconds later, and the second write carried the row from
 * BEFORE the first: the result was gone. Same for Passed tapped straight after
 * typing, and for a pull from the other device landing while the camera was
 * open. Reading the row inside the write is what makes a patch a patch. A
 * function patch sees the current row, for appends. A row that is gone stays
 * gone: patching it back is how a deleted record came back. */
/* AND IT READS IT IN THE SAME TRANSACTION IT WRITES IN. A get and a put in two
 * transactions let two patches fired a moment apart both read the row before
 * either wrote it — the second put the first's change back. A performance
 * run's numbers made that common: every box writes the product list whole,
 * and on a busy screen "packs made" then "rejects", typed and tabbed through,
 * lost the packs (lib/run). One readwrite transaction queues them. */
export async function patchTest(id: ID, patch: Partial<Test> | ((cur: Test) => Partial<Test>)): Promise<void> {
  const db = await getDB();
  const tx = db.transaction('tests', 'readwrite');
  const cur = await tx.store.get(id);
  if (!cur || cur.deletedAt) { await tx.done; return; }
  const p = typeof patch === 'function' ? patch(cur) : patch;
  await tx.store.put({ ...cur, ...p, updatedAt: now() });
  await tx.done;
  signalWrite();
  await followTest({ ...cur, ...p }, cur);
}

/** A test and everything under it. Both tombstoned, or the delete never leaves
 *  this device and the other one pushes its copy straight back. */
export async function deleteTest(id: ID, projectId: string): Promise<Restore> {
  const db = await getDB();
  const test = await db.get('tests', id);
  const items = (await db.getAllFromIndex('test_items', 'by_project', projectId)).filter(i => i.testId === id);
  const blobs = await keepBlobs([test, ...items].flatMap(blobKeysOf));
  const tx = db.transaction(['tests', 'test_items', 'media'], 'readwrite');
  await tx.objectStore('tests').delete(id);
  for (const i of items) await tx.objectStore('test_items').delete(i.id);
  /* The photos and videos go with the record. They did not: every deleted
     test left its evidence in the media store for ever, on every device. */
  for (const k of [test, ...items].flatMap(blobKeysOf)) await tx.objectStore('media').delete(k);
  await tx.done;
  await recordTombstones('tests', [id]);
  if (items.length) await recordTombstones('test_items', items.map(i => i.id));
  signalWrite();
  /* ITS PROGRAM FORGETS IT (18 October: a test deleted and its program
     still said "test 20 Oct") — db/programs forgetTest */
  const program = test?.programId ? await forgetTest(test as ProvingTest) : undefined;
  return async () => {
    if (test) await restoreRows('tests', [test]);
    await restoreRows('test_items', items);
    await putBlobsBack(blobs);
    if (program) await program();
  };
}

/** A PROGRAM DELETED WITH ITS TESTS STILL TO RUN — a booked test of a
 *  program that is gone would sit on Commission proving nothing (18
 *  October). A test that ran stays: it is what happened. One Undo puts the
 *  program and its tests back. */
export async function deleteProgramWithTests(programId: ID): Promise<Restore> {
  const db = await getDB();
  const booked = (await db.getAll('tests')).filter(t => t.programId === programId && !t.deletedAt && t.outcome === 'planned');
  const undos: Restore[] = [];
  for (const t of booked) undos.push(await deleteTest(t.id, t.projectId));
  undos.push(await deleteProgram(programId));
  return async () => { for (const u of undos.reverse()) await u(); };
}

/** What deleting a test would take with it, so the warning says a number rather
 *  than "and related data". */
export async function testContents(id: ID, projectId: string): Promise<{ found: number; next: number }> {
  const items = (await (await getDB()).getAllFromIndex('test_items', 'by_project', projectId))
    .filter(i => i.testId === id && !i.deletedAt);
  return {
    found: items.filter(i => i.kind === 'found').length,
    next: items.filter(i => i.kind === 'next').length,
  };
}

/* ---------- ONE NOUN: THE ACTION BECOMES A FIX ----------
 *
 * Rowland: "what's the difference between an action and a fix? I don't think
 * there is. Action could be something to do with training, a fix is usually a
 * physical object — but as a matter of fact they're just fixes. I think we only
 * need fix."
 *
 * He is right, and it is the fifth-concept rule doing its work: two nouns for
 * one job means choosing between them every time, and then the numbers split
 * across two rows of the table a client reads.
 *
 * So an agreed next step is no longer a line under a test. It is a FIX — the
 * same record a test is, with its own days, its own findings and its own card.
 * The words, whose it is and the date it was wanted all carry across; nothing
 * is thrown away.
 *
 * WHY THIS RUNS IN THE APP RATHER THAN AS SQL. The rows live on the device
 * first and in the cloud second, and a phone can be carrying one that has never
 * been pushed. Converting here means every device fixes its own and the result
 * syncs like any other edit.
 *
 * IT NEEDS NO FLAG TO SAY IT HAS RUN. Once a next step has become a fix there
 * is no next step left to find, so calling it twice does nothing — which is the
 * only kind of migration worth trusting. */
export async function actionsBecomeFixes(projectId: ID): Promise<number> {
  const db = await getDB();
  const items = (await db.getAllFromIndex('test_items', 'by_project', projectId))
    .filter(i => !i.deletedAt && i.kind === 'next');
  if (items.length === 0) return 0;

  const tests = (await db.getAllFromIndex('tests', 'by_project', projectId)).filter(t => !t.deletedAt);
  const topSort = tests.reduce((n, t) => Math.max(n, t.sort), 0);
  const at = now();
  let made = 0;

  for (const i of items) {
    /* An action that already became a test or a fix is accounted for by that
       record — converting it again would make a second one saying the same. */
    if (!i.becameTestId) {
      const parent = tests.find(t => t.id === i.testId);
      const fix: Test = {
        id: `${i.id}-fix`,
        projectId,
        kind: 'fix',
        title: i.what,
        assetId: parent?.assetId,
        /* Whose it was, and the day it was wanted — an action's two facts. */
        withWhom: i.owner,
        plannedFor: i.due,
        /* What it came out of, so the chain still reads: the observation that
           prompted it, or the note somebody left on the line. */
        passesIf: i.note,
        fromTestId: i.testId,
        outcome: i.doneAt ? 'passed' : 'planned',
        ranOn: i.doneAt ? isoDay(i.doneAt) : undefined,
        sort: topSort + 1 + made,
        createdAt: i.createdAt,
        updatedAt: at,
      };
      await db.put('tests', fix);
      /* The observation it came from points at the fix now, not at a line. */
      if (i.fromItemId) {
        const obs = await db.get('test_items', i.fromItemId);
        if (obs && !obs.deletedAt) {
          await db.put('test_items', { ...obs, becameItemId: undefined, becameTestId: fix.id, updatedAt: at });
        }
      }
      made++;
    }
    /* The line goes: soft-deleted, so the deletion travels to every device
       rather than the row reappearing on the next pull. */
    await db.put('test_items', { ...i, deletedAt: at, updatedAt: at });
  }

  signalWrite();
  return made;
}

/* ---------- what we found, and what happens next ---------- */

export async function listTestItems(projectId: string, { includeOutcomeLinks = false } = {}): Promise<TestItem[]> {
  const all = await (await getDB()).getAllFromIndex('test_items', 'by_project', projectId);
  return all.filter(i => !i.deletedAt && (includeOutcomeLinks || !isOutcomeNote(i.testId)));
}

export async function putTestItem(i: TestItem): Promise<void> {
  const db = await getDB();
  /* A part of a stage, as it was — so the program it is follows what the
     floor said of it (db/programs followPart, flow audit #3). */
  const before = i.kind === 'next' ? await db.get('test_items', i.id) : undefined;
  await db.put('test_items', { ...i, updatedAt: now() });
  signalWrite();
  await followPart(i, before);
}

export async function patchTestItem(id: ID, patch: Partial<TestItem> | ((cur: TestItem) => Partial<TestItem>)): Promise<void> {
  const db = await getDB();
  const cur = await db.get('test_items', id);
  if (!cur || cur.deletedAt) return;
  const p = typeof patch === 'function' ? patch(cur) : patch;
  await db.put('test_items', { ...cur, ...p, updatedAt: now() });
  signalWrite();
  await followPart({ ...cur, ...p }, cur);
}

export async function deleteTestItem(id: ID): Promise<Restore> {
  const db = await getDB();
  const item = await db.get('test_items', id);
  const blobs = await keepBlobs(blobKeysOf(item));
  const tx = db.transaction(['test_items', 'media'], 'readwrite');
  await tx.objectStore('test_items').delete(id);
  for (const k of blobKeysOf(item)) await tx.objectStore('media').delete(k);
  await tx.done;
  await recordTombstones('test_items', [id]);
  signalWrite();
  return async () => {
    if (item) await restoreRows('test_items', [item]);
    await putBlobsBack(blobs);
  };
}

/** Every blob a test, an observation or a machine points at. */
export function blobKeysOf(row?: { media?: { blobKey: string; thumbKey?: string }[]; docs?: { blobKey: string }[] }): string[] {
  if (!row) return [];
  return [
    ...(row.media ?? []).flatMap(m => [m.blobKey, m.thumbKey]),
    ...(row.docs ?? []).map(d => d.blobKey),
  ].filter((k): k is string => !!k);
}
