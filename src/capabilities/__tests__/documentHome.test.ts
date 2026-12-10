/* WHERE A CHARTER BELONGS (./documentHome; docs/LUNA-EVAL.md §5 — the packing exam's charter written on the DMAIC Define sheet).
 * Through runCall, the one door the colleague uses: charter words on the sheet refused and pointed at the charter; a charter started,
 * filled and corrected in place; a second never started; two charters on one project asked between, nothing written; the sheet's own
 * questions still written, saying the charter is a document of its own. */
import { describe, it, expect, beforeEach, vi } from 'vitest';
import 'fake-indexeddb/auto';
import { IDBFactory } from 'fake-indexeddb';
import type { CapCtx } from '../types';

beforeEach(() => { vi.stubGlobal('indexedDB', new IDBFactory()); vi.resetModules(); });
const NOW = Date.UTC(2026, 10, 12, 9);

async function seed() {
  const db = await import('../../db');
  const reg = await import('../registry');
  const lines = await import('../../lib/lines');
  const conv = await import('../../colleague/conversation');
  const a = await lines.addLineToFactory('Packing Line 1');
  await db.putStudy(conv.newConversation({ id: 'conv', at: NOW, name: 'AI' }));
  const ctx: CapCtx = { now: NOW, conversationId: 'conv', me: 'Rowland' };
  const run = (name: string, input: unknown) => reg.runCall(ctx, { id: `c-${name}-${Math.random()}`, name, input }, { confirmed: true });
  const p = await run('start_project', { name: 'Bagger stops', method: 'dmaic', lineIds: [a.id] });
  if (!p.ok) throw new Error(p.why);
  const pid = (p.data as { id: string }).id;
  return { db, run, pid, a };
}

describe('a charter goes to the charter, never the Define sheet', () => {
  it('the sponsor, target and date on the sheet are refused, nothing written, and the charter document named as the place', async () => {
    const { run, db, pid, a } = await seed();
    const {previewCall} = await import('../registry');
    const invalid = await previewCall({now: NOW, conversationId: 'conv'}, {id: 'bad-tool', name: 'start_project',
      input: {name: 'Unconfirmed project', method: 'dmaic', lineIds: [a.id], toolIds: ['stops']}});
    expect(!invalid.ok && invalid.why).toContain('describe_faultline');
    const r = await run('answer_method', { projectId: pid, answers: [{ field: 'problem', text: 'The bagger keeps stopping.' }, { field: 'sponsor', text: 'Mark Davies' }, { field: 'target', text: '30' }] });
    expect(r.ok).toBe(false);
    if (!r.ok) { expect(r.why).toMatch(/Nothing was written/); expect(r.why).toMatch(/start_draft \(kind doc, key charter/); }
    expect((await db.listTestItems(pid)).filter(x => x.kind === 'note')).toHaveLength(0);
  }, 60_000);

  it('started, filled, corrected in the same charter — a second start carries on with it', async () => {
    const { run, pid } = await seed();
    const s = await run('start_draft', { kind: 'doc', key: 'charter', projectId: pid });
    expect(s.ok).toBe(true);
    const draftId = (s as { data: { draftId: string } }).data.draftId;
    expect((await run('fill_draft', { draftId, values: [{ field: 'sponsor', value: 'Mark Davies', how: 'reported' }] })).ok).toBe(true);
    expect((await run('fill_draft', { draftId, values: [{ field: 'sponsor', value: 'Priya Shah', how: 'reported' }] })).ok).toBe(true);
    const again = await run('start_draft', { kind: 'doc', key: 'charter', projectId: pid, title: 'Another charter' });
    expect(again.ok && (again.data as { draftId: string }).draftId).toBe(draftId);
    /* with the charter in hand, Define's charter questions point at it rather than writing a second copy */
    const w = await run('answer_method', { projectId: pid, answers: [{ field: 'team', text: 'Me, Priya, Tom' }] });
    expect(w.ok).toBe(false);
    if (!w.ok) expect(w.why).toContain(`fill_draft (draftId ${draftId})`);
  }, 60_000);

  it('two charters on the project: asked which, nothing written, no third started', async () => {
    const { run, db, pid, a } = await seed();
    const base = { tool: 'doc', workspaceId: a.id, projectId: pid, facts: { docValues: {} }, uses: [], startedAt: NOW, createdAt: NOW, updatedAt: NOW } as const;
    await db.putStudy({ ...base, id: 'ch1', name: 'Charter — bagger', agreed: { doc: { def: 'charter' } } } as never);
    await db.putStudy({ ...base, id: 'ch2', name: 'Charter — bagger (Tom’s)', agreed: { doc: { def: 'charter' } } } as never);
    const w = await run('answer_method', { projectId: pid, answers: [{ field: 'sponsor', text: 'Priya Shah' }] });
    expect(w.ok).toBe(false);
    if (!w.ok) { expect(w.why).toMatch(/has 2 charters/); expect(w.why).toMatch(/Ask the person which/); }
    const s = await run('start_draft', { kind: 'doc', key: 'charter', projectId: pid });
    expect(s.ok).toBe(false);
    if (!s.ok) expect(s.why).toMatch(/No second charter was started/);
  }, 60_000);

  it.each(['thread', 'folder'])('resumes one charter across conversations linked by %s', async link => {
    const { db, run, pid, a } = await seed();
    const { newConversation } = await import('../../colleague/conversation');
    const { runCall } = await import('../registry');
    const { newLunaFolder } = await import('../../colleague/lunaFolder');
    const folder = newLunaFolder({id: 'bagger-work', name: 'Bagger project', at: NOW});
    const linkedFolder = {...folder, facts: {...folder.facts, faultlineProjectId: pid}};
    await db.putStudy(linkedFolder);
    const fileIn = link === 'folder' ? {folderId: folder.id} : {};
    await db.putStudy(newConversation({id: 'conv', name: 'AI', at: NOW, ...fileIn}));
    const target = link === 'folder' ? {} : {projectId: pid};
    const started = await run('start_draft', {kind: 'doc', key: 'charter', ...target, lineId: a.id});
    if (!started.ok) throw new Error(started.why);
    const { draftId } = started.data as { draftId: string };
    await run('fill_draft', { draftId, values: [{ field: 'sponsor', value: 'Priya Shah', how: 'reported' }] });
    await db.putStudy(newConversation({ id: 'next-day', at: NOW + 1, name: 'Shift handover', ...fileIn, thread: { id: 'subject', title: 'Bagger', scope: target } }));
    const next = (name: string, input: unknown, extra: Partial<CapCtx> = {}) => runCall(
      { now: NOW + 2, conversationId: 'next-day', ...extra }, { id: 'second-' + name, name, input }, { confirmed: true });
    const {savedHandover} = await import('../../colleague/savedHandover');
    const handover = await savedHandover({now:NOW+2,conversationId:'next-day'},{projectId:pid});
    expect(handover.words).toMatch(/Unfinished: .*charter/i);
    const {conversationFocus} = await import('../../colleague/turnRules');
    const focus = await conversationFocus('next-day', {}, {now: NOW + 2, conversationId: 'next-day'});
    expect(focus).toContain(`draft ${draftId}`);
    expect(focus).toContain('Still missing:');
    expect(focus).toMatch(/Saved method: .*DMAIC/);
    expect(focus).toContain('Do not start a second charter');
    expect(handover.refs.some(r => r.id === pid)).toBe(true);
    const state = await next('draft_state', {});
    expect(state.ok && JSON.stringify(state.data)).toContain('Priya Shah');
    const reused = await next('start_draft', {kind: 'doc', key: 'charter', ...target});
    expect(reused.ok && (reused.data as {draftId: string}).draftId).toBe(draftId);
    const changed = await next('fill_draft', {draftId, values: [{field: 'by', value: '2027-01-31', how: 'reported'}]});
    expect(changed.ok).toBe(true);
    const original = await run('draft_state', {draftId});
    expect(original.ok && JSON.stringify(original.data)).toContain('2027-01-31');
    const otherUser = await next('draft_state', {projectId: pid}, {userId:'another-person'});
    expect(JSON.stringify(otherUser)).not.toContain('Priya Shah');
    const otherProject = await next('draft_state', {projectId:'different-project'});
    expect(JSON.stringify(otherProject)).not.toContain('Priya Shah');
    const crossAccount = await next('fill_draft', {draftId, projectId: pid, values: [{field:'sponsor', value:'Other owner', how:'reported'}]}, {userId:'another-person'});
    expect(crossAccount.ok).toBe(false);
    const denied = await next('fill_draft', {draftId, values: [{field: 'sponsor', value: 'Unauthorised', how: 'reported'}]}, {level: 'client'});
    expect(denied.ok).toBe(false);
    const overview = await next('project_state', {projectId: pid});
    expect(overview.ok && JSON.stringify(overview.data)).toContain(draftId);
    const details = {problem: 'Bags not opening', measure: 'Downtime', unit: 'minutes per shift', baseline: 60,
      baselineHow: 'Shift log', target: 30, scopeIn: 'Bagger', scopeOut: 'Filler', lead: 'Rowland'};
    const ready = await next('fill_draft', {draftId, projectId: pid,
      values: Object.entries(details).map(([field, value]) => ({field, value, how: 'reported'}))});
    expect(ready.ok).toBe(true);
    const {PACKING} = await import('../../colleague/exam/packing');
    const env = {ids: {}, since: NOW, conversations: ['conv', 'next-day'], conversationId: 'next-day'};
    const seen = {ok: true, steps: [], unsure: [], reply: '', lineA: a.name, lineB: '', ids: {}};
    const opened = PACKING.find(t => t.id === 'charter')?.records;
    const finished = PACKING.find(t => t.id === 'finish')?.records;
    if (!opened || !finished) throw new Error('Packing exam is missing its charter record checks');
    await opened(env, seen);
    const finish = () => finished(env, seen);
    expect((await finish())[0].pass).toBe(false);
    const saved = await next('make_record', {draftId, ...target});
    if (!saved.ok) throw new Error(saved.why);
    expect((await finish())[0].pass).toBe(true);
    const repeated = await next('make_record', {draftId, projectId: pid});
    expect(!repeated.ok && repeated.why).toMatch(/already holds what was said/);
    const records = (await db.listAllStudies()).filter(study => study.tool === 'doc' && study.projectId === pid);
    expect(records).toHaveLength(1);
    expect(records[0].facts.docValues).toMatchObject({sponsor: 'Priya Shah', by: '2027-01-31', target: 30});
  }, 60_000);

  it('keeps a folder’s method out of unrelated line work, standalone work and archived folders', async () => {
    const {db, pid} = await seed();
    const {documentProject} = await import('../draftStore');
    const {newConversation} = await import('../../colleague/conversation');
    const {newLunaFolder} = await import('../../colleague/lunaFolder');
    const folder = newLunaFolder({id: 'folder', name: 'Packing project', at: NOW});
    const linkedFolder = {...folder, facts: {...folder.facts, faultlineProjectId: pid}};
    await db.putStudy(linkedFolder);
    const ctx = {now: NOW};
    const chat = newConversation({id: 'chat', name: 'Packing', folderId: folder.id, at: NOW});
    expect(await documentProject(ctx, chat)).toBe(pid);
    expect(await documentProject(ctx, chat, 'other-line')).toBeUndefined();
    const threaded = newConversation({id: 'threaded', name: 'Bagger', at: NOW, thread: {
      id: 'one', title: 'Packing line', scope: {projectId: pid},
    }});
    expect(await documentProject(ctx, threaded, 'other-line')).toBeUndefined();
    const thread = {id: 'loose', title: 'Separate work', scope: {}, status: 'current' as const,
      mode: 'standalone' as const, notes: [], refs: [], at: NOW};
    const standalone = {...chat, facts: {...chat.facts, threads: [thread]}};
    expect(await documentProject(ctx, standalone)).toBeUndefined();
    await db.patchStudy(folder.id, s => ({facts: {...s.facts, projectArchivedAt: NOW + 1}}));
    expect(await documentProject(ctx, chat)).toBeUndefined();
  });

  it('resumes an existing charter and adds the team without duplicating it or losing manual fields', async () => {
    const { run, db, pid, a } = await seed();
    await db.putStudy({
      id: 'existing-charter', name: 'Bagger charter', tool: 'doc', workspaceId: a.id, projectId: pid,
      facts: { docValues: { sponsor: 'Priya Shah', by: '2027-01-31', scopeIn: 'Bagger, all shifts', team: [{ id: 'manual-team', c: { name: 'Priya Shah', role: 'Sponsor' } }] } },
      agreed: { doc: { def: 'charter' } }, uses: [], startedAt: NOW, createdAt: NOW, updatedAt: NOW,
    } as never);
    const blocked = await run('start_draft', { kind: 'doc', key: 'charter', projectId: pid });
    expect(blocked.ok).toBe(false);
    if (!blocked.ok) expect(blocked.why).toContain('resume_document (studyId existing-charter)');
    const resumed = await run('resume_document', { studyId: 'existing-charter' });
    expect(resumed.ok).toBe(true);
    const draftId = (resumed as { data: { draftId: string } }).data.draftId;
    const again = await run('resume_document', { studyId: 'existing-charter' });
    expect(again.ok && (again.data as { draftId: string }).draftId).toBe(draftId);
    const filled = await run('fill_draft', { draftId, values: [{ field: 'team', value: { name: 'Tom Reed', role: 'Engineering' }, how: 'reported' }] });
    expect(filled.ok).toBe(true);
    const updated = await db.getStudy('existing-charter');
    expect(updated?.facts.docValues?.sponsor).toBe('Priya Shah');
    expect(updated?.facts.docValues?.by).toBe('2027-01-31');
    expect(updated?.facts.docValues?.scopeIn).toBe('Bagger, all shifts');
    expect((updated?.facts.docValues?.team as { c: Record<string, string | number> }[]).map(x => x.c.name)).toEqual(['Priya Shah', 'Tom Reed']);
    expect((await db.listAllStudies()).filter(s => s.agreed?.doc?.def === 'charter')).toHaveLength(1);
  }, 60_000);

  it('the sheet’s own questions still write — and say the charter is a document of its own', async () => {
    const { run, db, pid } = await seed();
    const w = await run('answer_method', { projectId: pid, answers: [{ field: 'risks', text: 'Engineering time.' }, { field: 'problem', text: 'The bagger keeps stopping.' }] });
    expect(w.ok).toBe(true);
    if (w.ok) expect(w.says).toMatch(/charter is its own document/);
    expect((await db.listTestItems(pid)).filter(x => x.kind === 'note')).toHaveLength(2);
  }, 60_000);
});
