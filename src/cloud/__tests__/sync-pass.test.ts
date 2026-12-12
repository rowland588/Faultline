/* A WHOLE SYNC PASS, against a cloud small enough to read.
 *
 * Each case here is a fault scripts/sync-two-devices.mjs found by driving two
 * real browsers — kept as a unit test too, so it fails on every commit rather
 * than only when somebody runs the harness:
 *
 *   - one row the cloud refused held back every row of its kind in the batch;
 *   - with no signal the pass reported "signed out", nothing counted the
 *     unsent work, and Sign out wiped it;
 *   - two triggers together ran two passes at once;
 *   - a second device sent back up every file it had only downloaded;
 *   - a file over the bucket's limit was "still to back up" for ever;
 *   - two devices editing different boxes of one test lost one of them. */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import 'fake-indexeddb/auto';
import { IDBFactory } from 'fake-indexeddb';

type Row = Record<string, unknown>;
const NET = { message: 'TypeError: Failed to fetch', details: '', hint: '', code: '' };

/** Just enough of supabase-js for the engine: the chains it builds, a rev per
 *  write, one statement per upsert (one refused row fails it all, as Postgres
 *  does), and a bucket with a size limit. */
function fakeCloud() {
  const tables = new Map<string, Map<string, Row>>();
  const objects = new Map<string, Blob>();
  let rev = 0;
  const c = {
    tables, objects,
    offline: false,
    missing: new Set<string>(),
    refuse: null as null | ((t: string, r: Row) => boolean),
    afterPull: null as null | ((t: string) => void),
    limit: Infinity,
    upserts: [] as { table: string; ids: string[]; ok: boolean }[],
    uploads: [] as string[],
    rejectUpload: false,
    removed: [] as string[],
    pulls: 0,
    rows: (t: string) => [...(tables.get(t)?.values() ?? [])],
    put(t: string, r: Row) { if (!tables.has(t)) tables.set(t, new Map()); tables.get(t)!.set(r.id as string, { ...r, rev: ++rev }); },
  };
  const chain = (table: string) => {
    const filters: ((r: Row) => boolean)[] = [];
    let op: { kind: 'select' } | { kind: 'upsert'; rows: Row[] } | { kind: 'update'; patch: Row } = { kind: 'select' };
    let order: string | null = null; let limit = Infinity;
    const run = async () => {
      await Promise.resolve();
      if (c.offline) return { data: null, error: NET };
      /* a table this build knows that the cloud has not had its SQL for yet — as PostgREST answers */
      if (c.missing.has(table)) return { data: null, error: { code: '42P01', message: `relation "public.${table}" does not exist`, details: null, hint: null } };
      if (op.kind === 'upsert') {
        const bad = c.refuse && op.rows.some(r => c.refuse!(table, r));
        c.upserts.push({ table, ids: op.rows.map(r => r.id as string), ok: !bad });
        if (bad) return { data: null, error: { code: '42501', message: `new row violates row-level security policy for table "${table}"`, details: null, hint: null } };
        /* As PostgREST answers a write asked for its rows: what was stored, rev and all. */
        const stored = op.rows.map(r => { c.put(table, { ...(tables.get(table)?.get(r.id as string) ?? {}), ...r }); return tables.get(table)!.get(r.id as string)!; });
        return { data: stored, error: null };
      }
      if (op.kind === 'update') {
        const hit = c.rows(table).filter(r => filters.every(f => f(r)));
        for (const r of hit) c.put(table, { ...r, ...op.patch });
        return { data: hit.map(r => tables.get(table)!.get(r.id as string)!), error: null };
      }
      if (table === 'tests') c.pulls++;
      let out = c.rows(table).filter(r => filters.every(f => f(r)));
      if (order) out = out.sort((a, b) => Number(a[order!]) - Number(b[order!]));
      const page = out.slice(0, limit);
      /* A write from the other device landing right after this pull, before the push. */
      if (c.afterPull) c.afterPull(table);
      return { data: page, error: null };
    };
    const b = {
      select: () => b,
      eq: (col: string, v: unknown) => { filters.push(r => r[col] === v); return b; },
      gt: (col: string, v: number) => { filters.push(r => Number(r[col]) > v); return b; },
      in: (col: string, vs: unknown[]) => { filters.push(r => vs.includes(r[col])); return b; },
      order: (col: string) => { order = col; return b; },
      limit: (n: number) => { limit = n; return b; },
      range: () => b,
      upsert: (rows: Row[]) => { op = { kind: 'upsert', rows }; return b; },
      update: (patch: Row) => { op = { kind: 'update', patch }; return b; },
      then: (res: (v: unknown) => unknown, rej: (e: unknown) => unknown) => run().then(res, rej),
    };
    return b;
  };
  const client = {
    from: chain,
    auth: { getSession: async () => ({ data: { session: { user: { id: 'u1', email: 'rowland@example.com' } } } }) },
    storage: { from: () => ({
      upload: async (key: string, blob: Blob) => {
        if (c.offline) return { error: { message: 'Failed to fetch' } };
        c.uploads.push(key);
        if (c.rejectUpload) return { error: {status:400,message:'Refused'} };
        if (blob.size > c.limit) return { error: { status: 413, statusCode: '413', message: 'The object exceeded the maximum allowed size' } };
        c.objects.set(key, blob);
        return { error: null };
      },
      download: async (path: string) => {
        const o = c.objects.get(path);
        return o ? { data: o, error: null } : { data: null, error: { status: 400, statusCode: '404', message: 'Object not found' } };
      },
      remove: async (paths: string[]) => {
        if (c.offline) return { data: null, error: { message: 'Failed to fetch' } };
        const gone = paths.filter(p => c.objects.delete(p));
        c.removed.push(...gone);
        return { data: gone.map(name => ({ name })), error: null };
      },
    }) },
  };
  return { c, client };
}

let cloud: ReturnType<typeof fakeCloud>['c'];
async function boot(f = fakeCloud()) {
  vi.resetModules();
  vi.stubGlobal('indexedDB', new IDBFactory());
  cloud = f.c;
  vi.doMock('../client', () => ({ cloudConfigured: true, supabase: f.client }));
  const db = await import('../../db');
  const sync = await import('../sync');
  return { db, sync };
}
const T = (id: string, extra: Row = {}) => ({ id, projectId: 'p1', kind: 'test' as const, title: id, outcome: 'planned' as const, sort: 1, createdAt: 1, updatedAt: 1, ...extra });
const I = (id: string, what: string) => ({ id, projectId: 'p1', testId: 't1', kind: 'found' as const, what, sort: 1, createdAt: 1, updatedAt: 1 });

describe('a sync pass', () => {
  beforeEach(() => { vi.unstubAllGlobals(); });

  it.each(['a3', 'eight-d'] as const)('restores %s evidence placement and linked actions on another device', async method => {
    const network = fakeCloud();
    const first = await boot(network);
    const project = await first.db.createProject('Wrapper investigation', '#000', undefined, undefined, 'board', method);
    const workspace = await first.db.createWorkspace('Wrapper line');
    await first.db.addPaceLine({projectId: project.id, workspaceId: workspace.id, name: workspace.name, key: workspace.id});
    const { methodByKey } = await import('../../lib/methods');
    const { methodPhaseOf, methodStandardView } = await import('../../lib/methodPlacement');
    const { methodAnswerItems, methodAnswerValues, answerScope } = await import('../../lib/methodSheet');
    const { trackWorksheetAction, worksheetAnswers } = await import('../../project/method/worksheetActions');
    const phase = { projectId: project.id, method, section: methodByKey(method)!.sections[1].name, standardView: 'balance' as const };
    await first.db.putStudy({id:'run', tool:'capability', name:'First run', projectId: project.id, workspaceId: workspace.id, facts:{},
      uses:[], startedAt:1, updatedAt:1, createdAt:1}, phase);
    await first.db.putStandard({id:'map', projectId: project.id, workspaceId: workspace.id, product:'Cartons', marks:[], sort:1, createdAt:1, updatedAt:1}, phase);
    const field = method === 'a3' ? 'counter' : 'act@1';
    await first.db.putTestItem({ ...I('draft', 'Reset the timing'), projectId: project.id, testId: answerScope(method, field), kind: 'note' });
    const actionId = await trackWorksheetAction(project.id, method, 1);
    await first.sync.syncNow();
    expect(first.sync.syncStatus()).toMatchObject({state:'idle', unsent:0, refused:[]});
    const sourcePart = method === 'a3' ? 'a3:counter@1' : 'eight-d:act@1';
    const action = cloud.rows('pace_todos').find(r => r.id === actionId);
    expect(action).toMatchObject({project_id:project.id, workspace_id:workspace.id, sources:[{
      kind:'result', part:'faultline:method-source:v1:' + sourcePart, href:expect.stringContaining('worksheetRow=1'),
    }]});

    const second = await boot(network);
    await second.sync.syncNow();
    const notes = await second.db.listTestItems(project.id);
    expect(methodPhaseOf(notes, method, 'study', 'run')).toBe(phase.section);
    expect(methodPhaseOf(notes, method, 'standard', 'map')).toBe(phase.section);
    expect(methodStandardView(notes, method, 'map')).toBe('balance');
    expect((await second.db.listStandards(project.id))[0].workspaceId).toBe(workspace.id);
    expect((await second.db.listStudies(project.id))[0].workspaceId).toBe(workspace.id);
    const [restored] = await second.db.listPaceTodos(project.id);
    expect(restored).toMatchObject({id:actionId, workspaceId:workspace.id, sources:[{kind:'method', id:project.id, part:sourcePart}]});
    expect(await (await import('../../project/method/worksheetActions')).trackWorksheetAction(project.id, method, 1)).toBe(actionId);
    await second.db.putPaceTodo({...restored, state:'done', outcome:'Queue cleared'});
    const { attachMethodEvidence } = await import('../../db/methodEvidence');
    const movedTo = methodByKey(method)!.sections[2].name;
    await attachMethodEvidence({...phase, section:movedTo}, 'study', 'run');
    await second.sync.syncNow();
    await first.sync.syncNow();
    const again = await first.db.listTestItems(project.id);
    expect(methodPhaseOf(again, method, 'study', 'run')).toBe(movedTo);
    const tracker = await first.db.listPaceTodos(project.id);
    expect(tracker).toHaveLength(1);
    expect(worksheetAnswers(method, methodAnswerValues(methodAnswerItems(again, project.id, method)), tracker))
      .toMatchObject({[field]:expect.stringContaining('Reset the timing'), 'tracked@1':actionId, 'actstate@1':'done', 'actoutcome@1':'Queue cleared'});
    expect(first.sync.syncStatus()).toMatchObject({state:'idle', unsent:0, refused:[]});
  }, 45000);

  it('one row the cloud refuses holds back only itself', async () => {
    const { db, sync } = await boot();
    await db.putTestItem(I('a', 'before it'));
    await db.putTestItem(I('b', 'REFUSE ME'));
    await db.putTestItem(I('c', 'after it'));
    cloud.refuse = (t, r) => t === 'test_items' && r.what === 'REFUSE ME';
    await sync.syncNow();
    expect(cloud.rows('test_items').map(r => r.what).sort()).toEqual(['after it', 'before it']);
    expect(sync.syncStatus().refused).toEqual([expect.objectContaining({ kind: 'test_items', rows: 1 })]);
    expect(sync.syncStatus().unsent).toBe(1);
    /* the rule lifted: it goes, and nothing is left */
    cloud.refuse = null;
    await sync.syncNow();
    expect(cloud.rows('test_items')).toHaveLength(3);
    expect(sync.syncStatus()).toMatchObject({ state: 'idle', refused: [], unsent: 0 });
  });

  /* THE LIBRARY BEFORE ITS MIGRATION (supabase/KEPT_PAPERS.sql, C4): a paper kept on the phone while the cloud has no kept_papers
     table yet. That one kind waits — counted unsent, its PDF not sent — and every other kind goes as before; once the table is
     there the paper and its file go on the next pass with nothing else to do. */
  it('a table the cloud has not got yet (the library before KEPT_PAPERS.sql) holds back only its own rows', async () => {
    const { db, sync } = await boot();
    cloud.missing.add('kept_papers');
    await db.putTestItem(I('a', 'a finding'));
    await db.putBlob('kept-p1', new Blob(['%PDF-1.4'], { type: 'application/pdf' }));
    await (await db.getDB()).put('kept_papers', { id: 'p1', key: 'kept-p1', name: 'Line 7.pdf', at: 1, size: 8, page: '#/lines/x/report', ids: [], kind: 'line-report', audience: 'client', updatedAt: 1 });
    await db.putTestItem(I('b', 'another finding'));
    await sync.syncNow();
    expect(cloud.rows('test_items').map(r => r.what).sort()).toEqual(['a finding', 'another finding']);
    expect(cloud.rows('kept_papers')).toEqual([]);
    expect(cloud.uploads).not.toContain('kept-p1');
    expect(sync.syncStatus()).toMatchObject({ schemaOutdated: true, unsent: 1, refused: [expect.objectContaining({ kind: 'kept_papers', rows: 1 })] });
    expect((await db.rawAll('kept_papers')).map(r => r.id)).toEqual(['p1']);     // kept on the device, as it was
    /* the SQL applied: it goes, its file with it */
    cloud.missing.delete('kept_papers');
    await sync.syncNow();
    expect(cloud.rows('kept_papers')).toEqual([expect.objectContaining({ id: 'p1', media_key: 'kept-p1', kind: 'line-report', audience: 'client' })]);
    expect(cloud.uploads).toContain('kept-p1');
    expect(sync.syncStatus()).toMatchObject({ unsent: 0, refused: [] });
  });

  it('with no signal says it is waiting, counts what is unsent, and never says "signed out"', async () => {
    const { db, sync } = await boot();
    cloud.offline = true;
    await db.putTestItem(I('a', 'filmed with no signal'));
    await sync.syncNow();
    const s = sync.syncStatus();
    expect(s.state).toBe('error');
    expect(s.unsent).toBe(1);
    expect(s.refused ?? []).toEqual([]);              // a dropped connection is not the cloud refusing
    cloud.offline = false;
    await sync.syncNow();
    expect(sync.syncStatus()).toMatchObject({ state: 'idle', unsent: 0 });
    expect(cloud.rows('test_items')).toHaveLength(1);
  });

  it('two calls at once run one pass, not two', async () => {
    const { db, sync } = await boot();
    await db.putTest(T('t1'));
    await Promise.all([sync.syncNow(), sync.syncNow(), sync.syncNow()]);
    expect(cloud.pulls).toBe(1);
    expect(cloud.upserts.filter(u => u.table === 'tests')).toHaveLength(1);
  });

  it('does not send back up a file it only downloaded', async () => {
    const { db, sync } = await boot();
    const media = [{ id: 'm1', kind: 'video', blobKey: 'blob-film', mime: 'video/webm', capturedAt: 1 }];
    cloud.put('tests', { id: 't1', project_id: 'p1', kind: 'test', title: 'Run', outcome: 'planned', media, sort: 1, created_at: 1, updated_at: 5 });
    cloud.objects.set('blob-film', new Blob([new Uint8Array([0x1a, 0x45, 0xdf, 0xa3, 1, 2, 3])], { type: 'video/webm' }));
    await sync.syncNow();
    for (let i = 0; i < 50 && !(await db.hasBlob('blob-film')); i++) await new Promise(r => setTimeout(r, 10));
    expect(await db.hasBlob('blob-film')).toBe(true);
    await db.patchTest('t1', { result: 'edited on the laptop' });
    await sync.syncNow();
    expect(cloud.rows('tests')[0].result).toBe('edited on the laptop');
    expect(cloud.uploads).toEqual([]);
  });

  it('paces a refused object across saves, keeping it pending until it really uploads', async () => {
    const {db,sync} = await boot();
    const device = cloud;
    device.rejectUpload = true;
    const media = [{id:'m1',kind:'video' as const,blobKey:'retry-me',mime:'video/webm',capturedAt:1}];
    await db.putBlob('retry-me',new Blob(['local'], {type:'video/webm'}));
    await db.putTest(T('t1',{media}));
    await db.putTest(T('t2',{media}));
    await sync.syncNow();
    await sync.syncNow();
    expect(cloud.uploads).toEqual(['retry-me']);
    expect(sync.syncStatus().pendingUp).toBe(1);
    expect(await db.getBlob('retry-me')).toBeTruthy();
    device.rejectUpload = false;
    const clock = vi.spyOn(Date,'now').mockReturnValue(Date.now()+61000);
    try {
      await sync.syncNow();
      expect(cloud.uploads).toEqual(['retry-me','retry-me']);
      expect(sync.syncStatus().pendingUp).toBe(0);
      expect(cloud.objects.has('retry-me')).toBe(true);
    } finally { clock.mockRestore(); }
  });

  it('a file over the limit is named too big, sent once, and not counted as still to back up', async () => {
    const { db, sync } = await boot();
    cloud.limit = 4;
    await db.putBlob('blob-big', new Blob([new Uint8Array(10)], { type: 'video/webm' }));
    await db.putTest(T('t1', { media: [{ id: 'm1', kind: 'video', blobKey: 'blob-big', mime: 'video/webm', capturedAt: 1 }] }));
    await sync.syncNow();
    await sync.syncNow();
    expect(cloud.uploads).toEqual(['blob-big']);
    expect(sync.syncStatus()).toMatchObject({ pendingUp: 0, tooBig: [{ key: 'blob-big', bytes: 10 }] });
    expect(cloud.rows('tests')).toHaveLength(1);       // the record itself still went
  });

  it('two devices editing different boxes of one test keep both', async () => {
    const { db, sync } = await boot();
    await db.putTest(T('t1'));
    await sync.syncNow();                              // agreed with the cloud
    /* the other device changes the result, and the cloud has it… */
    const theirs = cloud.rows('tests')[0];
    cloud.put('tests', { ...theirs, result: 'PHONE: 72 ppm', updated_at: Number(theirs.updated_at) + 10 });
    /* …while this one, offline, changed who it was done with — later */
    await new Promise(r => setTimeout(r, 5));
    await db.patchTest('t1', { withWhom: 'LAPTOP: Brillopak' });
    await sync.syncNow();
    const row = cloud.rows('tests')[0];
    expect(row).toMatchObject({ result: 'PHONE: 72 ppm', with_whom: 'LAPTOP: Brillopak' });
    expect(await db.getDB().then(d => d.get('tests', 't1'))).toMatchObject({ result: 'PHONE: 72 ppm', withWhom: 'LAPTOP: Brillopak' });
  });

  it('two edits in the same millisecond on two devices are both kept, not taken for an echo', async () => {
    const { db, sync } = await boot();
    await db.putTest(T('t1'));
    await sync.syncNow();
    await db.patchTest('t1', { withWhom: 'LAPTOP: Brillopak' });
    const mine = await db.getDB().then(d => d.get('tests', 't1'));
    const theirs = cloud.rows('tests')[0];
    /* the phone's edit carries exactly this device's clock */
    cloud.put('tests', { ...theirs, result: 'PHONE: 72 ppm', updated_at: mine!.updatedAt });
    await sync.syncNow();
    expect(cloud.rows('tests')[0]).toMatchObject({ result: 'PHONE: 72 ppm', with_whom: 'LAPTOP: Brillopak' });
  });
});

/* A VIDEO STUDY'S FOOTAGE (lib/video/footage, supabase/VIDEO_MEDIA.sql): up
   with its study, and once deleted, forgotten here and taken out of the cloud. */
describe('a video study’s footage', () => {
  beforeEach(() => { vi.unstubAllGlobals(); });
  const facts = {
    video: {
      media: { id: 'm1', blobKey: 'video-1', mime: 'video/mp4', capturedAt: 1 },
      facts: { fileName: 'line4.mp4', mime: 'video/mp4', bytes: 4, durationSec: 30, width: 640, height: 360, orientation: 'landscape' as const },
      job: { state: 'review' as const, progress: 1, attempts: 1, config: { sampleSec: 0.2, readWidth: 160, zones: [], sensitivity: 4, joinGapSec: 0.5, minEventSec: 0.6, version: 'motion-1' }, updatedAt: 1 },
    },
  };
  const S = { id: 's1', tool: 'balance' as const, name: 'Line 4', facts, uses: [], startedAt: 1, createdAt: 1, updatedAt: 1 };

  it('goes up with the study; deleted, it is forgotten here and taken out of the cloud', async () => {
    const { db, sync } = await boot();
    const { withoutFootage } = await import('../../tools/video/footage');
    await db.putBlob('video-1', new Blob(['film'], { type: 'video/mp4' }));
    await db.putStudy(S);
    await sync.syncNow();
    expect(cloud.objects.has('video-1')).toBe(true);
    expect((cloud.rows('studies')[0].facts as typeof facts).video.media.blobKey).toBe('video-1');

    /* deleted — this device's copy left for the sync to forget, as on a device that did not delete it */
    await db.patchStudy('s1', cur => ({ facts: withoutFootage(cur.facts, 50, 'Rowland'), updatedAt: 2 }));
    await sync.syncNow();
    expect(await db.hasBlob('video-1')).toBe(false);
    expect(cloud.removed).toEqual(['video-1']);
    expect(cloud.objects.has('video-1')).toBe(false);
    const row = cloud.rows('studies')[0].facts as { video: { media: { blobKey: string } }; videoGone: { key: string } };
    expect(row.video.media.blobKey).toBe('');
    expect(row.videoGone.key).toBe('video-1');
    /* tried once: the next pass asks the cloud nothing more */
    await sync.syncNow();
    expect(cloud.removed).toEqual(['video-1']);
  });

  it('deleted on the laptop while the phone wrote the video later: the cloud never names it again', async () => {
    const { db, sync } = await boot();
    const { withoutFootage } = await import('../../tools/video/footage');
    await db.putBlob('video-1', new Blob(['film'], { type: 'video/mp4' }));
    await db.putStudy(S);
    await sync.syncNow();
    /* the phone, still reading the footage, writes the video again — after the laptop's delete */
    await db.patchStudy('s1', cur => ({ facts: withoutFootage(cur.facts, 50, 'Rowland'), updatedAt: 2 }));
    const there = cloud.rows('studies')[0];
    cloud.put('studies', { ...there, facts: { ...facts, video: { ...facts.video, job: { ...facts.video.job, progress: 0.5, updatedAt: 9 } } }, updated_at: 9 });
    await sync.syncNow();
    await sync.syncNow();
    const f = cloud.rows('studies')[0].facts as { video: { media: { blobKey: string }; job: { progress: number } }; videoGone?: { key: string } };
    expect(f.videoGone?.key).toBe('video-1');
    expect(f.video.media.blobKey).toBe('');
    expect(cloud.objects.has('video-1')).toBe(false);
    expect(await db.hasBlob('video-1')).toBe(false);
  });
});

describe('mergeRows — who moved which box', () => {
  it('takes each side’s own change, and the newer clock only where both changed', async () => {
    const { mergeRows } = await import('../sync');
    const base = { id: 'x', a: 1, b: 1, c: 1, updated_at: 1 };
    const mine = { id: 'x', a: 2, b: 1, c: 3, updated_at: 3 };
    const theirs = { id: 'x', a: 1, b: 2, c: 4, updated_at: 2, rev: 9 };
    expect(mergeRows(base, mine, theirs, true)).toEqual({ row: { id: 'x', a: 2, b: 2, c: 3, updated_at: 2, rev: 9 }, ours: true, lost: [] });
    expect(mergeRows(base, mine, theirs, false)).toEqual({ row: { id: 'x', a: 2, b: 2, c: 4, updated_at: 2, rev: 9 }, ours: true, lost: ['c'] });
  });
  it('keeps a clip filmed offline AND a photo added elsewhere', async () => {
    const { mergeRows } = await import('../sync');
    const p = { id: 'p' }, v1 = { id: 'v1' }, v2 = { id: 'v2' }, ph = { id: 'ph' };
    const r = mergeRows({ media: [p, v1] }, { media: [p, v1, v2] }, { media: [p, ph] }, false);
    expect((r.row.media as { id: string }[]).map(m => m.id)).toEqual(['p', 'ph', 'v2']);   // v1 removed there, v2 added here
  });
  it('two devices drilling one cause each keep the branch they added (FC-148, the why tree)', async () => {
    const { mergeRows } = await import('../sync');
    const w1 = { id: 'w1', text: 'No written standard', of: 'cause' }, w2 = { id: 'w2', text: 'Trainer has no time', of: 'cause' };
    const base = { causes: [{ id: 'c', text: 'Poor training', whys: [w1] }] };
    const mine = { causes: [{ id: 'c', text: 'Poor training', whys: [w1, { id: 'w3', text: 'Nobody owns it', of: 'w1' }] }] };
    const theirs = { causes: [{ id: 'c', text: 'Poor training', whys: [w1, w2] }] };
    for (const mineNewer of [true, false]) {
      const merged = (mergeRows(base, mine, theirs, mineNewer).row.causes as { whys: { id: string }[] }[])[0];
      expect(merged.whys.map(w => w.id).sort()).toEqual(['w1', 'w2', 'w3']);
    }
  });
  it('numbers put in for one product on the phone and another on the laptop both stay', async () => {
    const { mergeRows } = await import('../sync');
    const base = { runs: [{ id: 'a', product: 'Red' }, { id: 'b', product: 'White' }] };
    const mine = { runs: [{ id: 'a', product: 'Red', day: { packs: 3720 } }, { id: 'b', product: 'White' }] };
    const theirs = { runs: [{ id: 'a', product: 'Red' }, { id: 'b', product: 'White', day: { packs: 3550 } }, { id: 'c', product: 'Piper' }] };
    for (const mineNewer of [true, false]) {
      expect(mergeRows(base, mine, theirs, mineNewer).row.runs).toEqual([
        { id: 'a', product: 'Red', day: { packs: 3720 } }, { id: 'b', product: 'White', day: { packs: 3550 } }, { id: 'c', product: 'Piper' }]);
    }
    /* Both changed the same product: the newer, as any box both changed. */
    const both = mergeRows(base, mine, { runs: [{ id: 'a', product: 'Red', day: { packs: 1 } }, base.runs[1]] }, false);
    expect((both.row.runs as { day?: unknown }[])[0].day).toEqual({ packs: 1 });
  });
  it('has nothing of ours when we changed nothing the cloud lacks', async () => {
    const { mergeRows } = await import('../sync');
    expect(mergeRows({ a: 1 }, { a: 2 }, { a: 2 }, true).ours).toBe(false);
  });
});

describe('reading what went wrong', () => {
  it('tells no connection from the cloud saying no', async () => {
    const { isNoConnection, isTooLarge } = await import('../sync');
    expect(isNoConnection(NET)).toBe(true);
    expect(isNoConnection({ message: 'Load failed' })).toBe(true);
    expect(isNoConnection({ code: '42501', message: 'new row violates row-level security policy' })).toBe(false);
    expect(isTooLarge({ status: 413, statusCode: '413', message: 'The object exceeded the maximum allowed size' })).toBe(true);
    expect(isTooLarge({ status: 400, statusCode: '404', message: 'Object not found' })).toBe(false);
  });
});

describe('mergeRows — a study’s facts, one level down (docs/BUILD.md, 2b)', () => {
  const r = (id: string, value: number, struck?: boolean) => ({ id, value, at: 1, ...(struck ? { struck } : {}) });
  it('readings added on two phones at once are all kept, and a strike on one holds', async () => {
    const { mergeRows } = await import('../sync');
    const base = { id: 's', facts: { readings: [r('r1', 401.2), r('r2', 400.9)] } };
    const mine = { id: 's', facts: { readings: [r('r1', 401.2), r('r2', 400.9), r('r3', 402.0), r('r4', 401.5)] } };
    const theirs = { id: 's', facts: { readings: [r('r1', 401.2, true), r('r2', 400.9), r('r5', 399.9)] } };
    for (const mineNewer of [true, false]) {
      const out = mergeRows(base, mine, theirs, mineNewer, ['facts']);
      const got = (out.row.facts as { readings: { id: string; struck?: boolean }[] }).readings;
      expect(got.map(x => x.id)).toEqual(['r1', 'r2', 'r5', 'r3', 'r4']);
      expect(got.find(x => x.id === 'r1')?.struck).toBe(true);
      expect(out.ours).toBe(true);
      expect(out.lost).toEqual([]);
    }
  });
  it('a check log’s results from two phones are all kept, a strike holds, and the tags beside them (FC-236)', async () => {
    const { mergeRows } = await import('../sync');
    const res = (id: string, outcome: string, struck?: boolean) => ({ id, checkId: 'c1', at: 1, outcome, ...(struck ? { struck } : {}) });
    const base = { id: 's', agreed: { log: { key: 'metal-detection' } }, facts: { results: [res('a', 'pass'), res('b', 'pass')] } };
    const mine = { ...base, facts: { results: [res('a', 'pass'), res('b', 'pass'), res('c', 'fail')], tags: [{ id: 't1' }] } };
    const theirs = { ...base, facts: { results: [res('a', 'pass', true), res('b', 'pass'), res('d', 'pass')] } };
    for (const mineNewer of [true, false]) {
      const out = mergeRows(base, mine, theirs, mineNewer, ['facts']);
      const facts = out.row.facts as { results: { id: string; struck?: boolean }[]; tags: { id: string }[] };
      expect(facts.results.map(x => x.id).sort()).toEqual(['a', 'b', 'c', 'd']);
      expect(facts.results.find(x => x.id === 'a')?.struck).toBe(true);
      expect(facts.tags).toEqual([{ id: 't1' }]);
      expect(out.lost).toEqual([]);
    }
  });
  it('a list one side started and the other never had is kept, beside the other’s', async () => {
    const { mergeRows } = await import('../sync');
    const out = mergeRows({ facts: {} }, { facts: { laps: [{ id: 'l1' }] } }, { facts: { readings: [{ id: 'r1' }] } }, false, ['facts']);
    expect(out.row.facts).toEqual({ readings: [{ id: 'r1' }], laps: [{ id: 'l1' }] });
  });
  it('a plain value both changed inside it goes to the newer, and the loser is named', async () => {
    const { mergeRows } = await import('../sync');
    const out = mergeRows({ facts: { shift: 1 } }, { facts: { shift: 2 } }, { facts: { shift: 3 } }, false, ['facts']);
    expect(out.row.facts).toEqual({ shift: 3 });
    expect(out.lost).toEqual(['facts']);
  });
  it('a walk’s stops from two devices are all kept once each stop has an id', async () => {
    const { mergeRows } = await import('../sync');
    const { stampWalkFacts, walkStopId } = await import('../../lib/walk');
    const filler = { at: 10, how: 'said' as const, area: 'The filler' };
    const capper = { at: 20, how: 'said' as const, area: 'The capper' };
    const labeler = { at: 30, how: 'said' as const, area: 'The labeler' };
    expect(walkStopId(filler)).toBe(walkStopId({ ...filler }));
    expect(walkStopId(capper)).not.toBe(walkStopId(filler));
    expect(walkStopId({ id: 'kept', ...filler })).toBe('kept');
    const bare = mergeRows({ facts: { walk: [filler] } }, { facts: { walk: [filler, labeler] } }, { facts: { walk: [filler, capper] } }, false, ['facts']);
    expect((bare.row.facts as { walk: { area: string }[] }).walk.map(s => s.area)).toEqual(['The filler', 'The capper']);
    const base = { facts: stampWalkFacts({ walk: [filler] }) };
    const mine = { facts: stampWalkFacts({ walk: [filler, labeler] }) };
    const theirs = { facts: stampWalkFacts({ walk: [filler, capper] }) };
    for (const mineNewer of [true, false]) {
      const out = mergeRows(base, mine, theirs, mineNewer, ['facts']);
      expect((out.row.facts as { walk: { id: string; area: string }[] }).walk.map(s => s.area)).toEqual(['The filler', 'The capper', 'The labeler']);
      expect(out.lost).toEqual([]);
      expect(out.ours).toBe(true);
    }
  });
  it('names added in the room on two devices are all kept, and a name taken off stays off', async () => {
    const { mergeRows } = await import('../sync');
    const added = mergeRows({ facts: { room: ['Sarah — quality'] } }, { facts: { room: ['Sarah — quality', 'Priya — engineering'] } }, { facts: { room: ['Sarah — quality', 'Jason — maintenance'] } }, false, ['facts']);
    expect(added.row.facts).toEqual({ room: ['Sarah — quality', 'Jason — maintenance', 'Priya — engineering'] });
    expect(added.lost).toEqual([]);
    const cleared = mergeRows({ facts: { room: ['Sarah — quality'] } }, { facts: { room: ['Sarah — quality', 'Jason — maintenance'] } }, { facts: { room: [] } }, true, ['facts']);
    expect((cleared.row.facts as { room: string[] }).room).toEqual(['Jason — maintenance']);
  });
  it('a note’s lines and its photo from two devices are all kept', async () => {
    const { mergeRows } = await import('../sync');
    const { talkMediaKeys } = await import('../../tools/talk/talk');
    const photo = { id: 'p', at: 2, kind: 'photo', media: { blobKey: 'photo-1', mime: 'image/jpeg' } };
    const said = { id: 'a', at: 1, kind: 'said', text: 'The filler is slow' };
    const base = { turns: [said, photo] };
    const out = mergeRows(
      { facts: base },
      { facts: { turns: [...base.turns, { id: 'b', at: 3, kind: 'said', text: 'Labeler is down' }] } },
      { facts: { turns: [...base.turns, { id: 'c', at: 4, kind: 'said', text: 'Capper jammed' }] } },
      false,
      ['facts'],
    );
    const turns = (out.row.facts as { turns: { id: string; kind?: string; media?: { blobKey: string; mime: string } }[] }).turns;
    expect(turns.map(t => t.id)).toEqual(['a', 'p', 'c', 'b']);
    expect(talkMediaKeys({ turns: turns as never }).map(file => file.key)).toEqual(['photo-1']);
    expect(out.lost).toEqual([]);
  });
  it('a column not named nested still goes whole to the newer, as before', async () => {
    const { mergeRows } = await import('../sync');
    const out = mergeRows({ agreed: { a: 1, b: 1 } }, { agreed: { a: 2, b: 1 } }, { agreed: { a: 1, b: 2 } }, false, ['facts']);
    expect(out.row.agreed).toEqual({ a: 1, b: 2 });
    expect(out.lost).toEqual(['agreed']);
  });
});

describe('mergeRows — what is not an edit', () => {
  it('leaves a column only the cloud has, and who pushed it, as theirs', async () => {
    const { mergeRows } = await import('../sync');
    const r = mergeRows({ a: 1, legacy: 7, owner_id: 'them' }, { a: 1, owner_id: 'me' }, { a: 1, legacy: 7, owner_id: 'them' }, true);
    expect(r).toEqual({ row: { a: 1, legacy: 7, owner_id: 'them' }, ours: false, lost: [] });
  });
});

describe('a push never lands over somebody else\'s write (the cloud\'s rev)', () => {
  const r = (id: string, value: number, struck?: boolean) => ({ id, value, at: 1, ...(struck ? { struck } : {}) });
  const ids = (x?: { id: string }[]) => (x ?? []).map(y => y.id).sort().join(',');
  it('a row the cloud moved since we pulled is pulled again, merged with ours and sent again, in the one pass', async () => {
    const { db, sync } = await boot();
    const t = Date.now();
    await db.putStudy({ id: 's', tool: 'capability', name: 'Weight 400 g', facts: { readings: [r('r1', 401.2), r('r2', 400.9)] }, uses: [], startedAt: t, createdAt: t, updatedAt: t });
    await sync.syncNow();
    const theirs = cloud.rows('studies')[0];
    expect(theirs.rev).toBeGreaterThan(0);
    /* ours: a reading and a strike, unsent */
    await db.patchStudy('s', cur => ({ facts: { ...cur.facts, readings: [...(cur.facts.readings ?? []).map(x => (x.id === 'r1' ? { ...x, struck: true } : x)), r('r5', 399.9)] } }));
    /* theirs: two readings, landing after our pull of the table and before our push */
    cloud.afterPull = table => { if (table !== 'studies') return; cloud.afterPull = null; cloud.put('studies', { ...theirs, facts: { readings: [r('r1', 401.2), r('r2', 400.9), r('r3', 402.0), r('r4', 401.5)] }, updated_at: Number(theirs.updated_at) + 5 }); };
    await sync.syncNow();
    const cl = cloud.rows('studies')[0].facts as { readings: { id: string; struck?: boolean }[] };
    const here = await db.getStudy('s');
    expect(ids(cl.readings)).toBe('r1,r2,r3,r4,r5');
    expect(ids(here?.facts.readings)).toBe('r1,r2,r3,r4,r5');
    expect(cl.readings.find(x => x.id === 'r1')?.struck).toBe(true);
    expect(sync.syncStatus().unsent).toBe(0);
    expect(sync.syncStatus().overwritten ?? []).toEqual([]);
    /* the trace says what happened, by name */
    expect(sync.syncTrace().some(l => /push studies s moved under us/.test(l))).toBe(true);
  });
  it('the same column changed on both sides, ours older: theirs stands, ours is named, nothing goes up over it', async () => {
    const { db, sync } = await boot();
    await db.putTest(T('t1', { result: 'first' }));
    await sync.syncNow();
    const theirs = cloud.rows('tests')[0];
    const mine = (await db.listTests('p1')).find(x => x.id === 't1')!;
    await db.putTest({ ...mine, result: 'ours, older', updatedAt: Date.now() + 1 });
    cloud.afterPull = table => { if (table !== 'tests') return; cloud.afterPull = null; cloud.put('tests', { ...theirs, result: 'theirs, newer', updated_at: Date.now() + 5000 }); };
    await sync.syncNow();
    expect(cloud.rows('tests')[0].result).toBe('theirs, newer');
    expect((await db.listTests('p1')).find(x => x.id === 't1')?.result).toBe('theirs, newer');
    expect(sync.syncStatus().overwritten?.map(o => o.id)).toEqual(['t1']);
    expect(sync.syncStatus().unsent).toBe(0);
  });
});

describe('a note reaches the other signed-in device', () => {
  const waitFor = async (has: () => Promise<boolean>) => {
    for (let i = 0; i < 40; i++) {
      if (await has()) return;
      await new Promise(resolve => setTimeout(resolve, 15));
    }
    throw new Error('the photo did not arrive');
  };
  it('keeps both devices’ lines, stops, room names, and the photograph', async () => {
    const network = fakeCloud();
    const phone = await boot(network);
    await phone.db.putBlob('photo-1', new Blob(['img'], { type: 'image/jpeg' }));
    const at = 1_700_000_000_000;
    await phone.db.putStudy({
      id: 'note1', tool: 'talk', name: 'Walk',
      facts: {
        colleague: true, note: true,
        turns: [
          { id: 't-phone', at, kind: 'said', text: 'The filler is slow' },
          { id: 't-photo', at: at + 1, kind: 'photo', media: { blobKey: 'photo-1', mime: 'image/jpeg' } },
        ],
        walk: [{ at, how: 'said', area: 'The filler' }],
        position: { at, how: 'said', area: 'The filler' },
        room: ['Sarah — quality'],
      } as never,
      uses: [], startedAt: at, createdAt: at, updatedAt: at,
    });
    await phone.sync.syncNow();
    expect(phone.sync.syncStatus()).toMatchObject({ state: 'idle', unsent: 0 });
    const up = cloud.rows('studies').find(row => row.id === 'note1');
    const upWalk = (up?.facts as { walk?: { id?: string; area?: string }[] } | undefined)?.walk ?? [];
    expect(upWalk[0]?.area).toBe('The filler');
    expect(upWalk[0]?.id).toMatch(/^w/);
    expect(cloud.objects.has('photo-1')).toBe(true);

    const tablet = await boot(network);
    await tablet.sync.syncNow();
    await waitFor(() => tablet.db.hasBlob('photo-1'));
    const arrived = await tablet.db.getStudy('note1');
    expect(arrived?.facts.turns?.map(turn => turn.id).sort()).toEqual(['t-phone', 't-photo']);

    await tablet.db.patchStudy('note1', cur => ({
      facts: {
        ...cur.facts,
        turns: [...(cur.facts.turns ?? []), { id: 't-tablet', at: at + 20, kind: 'said', text: 'Capper jammed' }],
        walk: [...((cur.facts as { walk?: unknown[] }).walk ?? []), { at: at + 20, how: 'said', area: 'The capper' }],
        room: [...((cur.facts as { room?: string[] }).room ?? []), 'Jason — maintenance'],
      } as never,
    }));
    await tablet.sync.syncNow();

    await phone.db.patchStudy('note1', cur => ({
      facts: {
        ...cur.facts,
        turns: [...(cur.facts.turns ?? []), { id: 't-phone-2', at: at + 30, kind: 'said', text: 'Labeler is down' }],
        walk: [...((cur.facts as { walk?: unknown[] }).walk ?? []), { at: at + 30, how: 'said', area: 'The labeler' }],
        room: [...((cur.facts as { room?: string[] }).room ?? []), 'Priya — engineering'],
      } as never,
    }));
    await phone.sync.syncNow();

    const merged = cloud.rows('studies').find(row => row.id === 'note1')?.facts as {
      turns: { id: string; media?: { blobKey?: string } }[];
      walk: { area: string }[];
      room: string[];
    };
    expect(merged.turns.map(turn => turn.id).sort()).toEqual(['t-phone', 't-phone-2', 't-photo', 't-tablet']);
    expect(merged.walk.map(stop => stop.area)).toEqual(['The filler', 'The capper', 'The labeler']);
    expect(merged.room).toEqual(['Sarah — quality', 'Jason — maintenance', 'Priya — engineering']);
    expect(merged.turns.find(turn => turn.id === 't-photo')?.media?.blobKey).toBe('photo-1');
    expect(phone.sync.syncStatus().unsent).toBe(0);

    await tablet.sync.syncNow();
    const back = await tablet.db.getStudy('note1');
    expect(back?.facts.turns?.map(turn => turn.id).sort()).toEqual(['t-phone', 't-phone-2', 't-photo', 't-tablet']);
    expect((back?.facts as { walk?: { area: string }[] }).walk?.map(stop => stop.area)).toEqual(['The filler', 'The capper', 'The labeler']);
    expect(await tablet.db.hasBlob('photo-1')).toBe(true);
  });
});
