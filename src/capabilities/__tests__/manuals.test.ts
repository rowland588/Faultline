/* Luna's doors onto a machine's manual (13 November, docs/ASSET-DOCUMENTS.md): the manual's words are on the record; she finds what it
 * says with its page, drafts the PM list the OEM states (rules first; her additions only if their words are on the page), and makes it a
 * Planned maintenance log on the person's word. The manual is the made-up bagger manual of lib/manual's tests. */
import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { CapCtx } from '../types';

const PAGES = [
  `BX-200 Vertical bagger — Operating manual\n1 Technical data\nMaximum speed 120 bags per minute\nBag width 80 – 250 mm`,
  `7 Maintenance\nLubricate the main drive chain every 500 operating hours with ISO VG 68 oil.\n\n\nDaily\n• Clean the film path and the forming shoulder\nWeekly\n- Inspect the sealing jaw PTFE tape and replace if marked`,
  `7.3 Other\nThe vacuum pump filter is a wear part. Renew the filter element when the gauge reads below 0.6 bar or at twelve-week intervals at the latest.`,
  `5 Changing the film reel\nWARNING — Keep hands clear of the splice knife.\n1. Press STOP when the splice mark reaches the splice table.\n2. Load the new reel so that it unwinds from the top. Tighten the expand-collar and re-apply the brake.\n3. Press START and check the first ten bags.\n6 Clearing a jam\n1. Press STOP and open the front guard.\n2. Remove the jammed bag.`,
];
const ctx = (o: Partial<CapCtx> = {}): CapCtx => ({ now: Date.UTC(2026, 10, 13, 9), isSuper: true, ...o });
const call = (name: string, input: unknown) => ({ id: `c-${name}`, name, input });

async function seed() {
  vi.resetModules();
  vi.stubGlobal('indexedDB', new (await import('fake-indexeddb')).IDBFactory());
  const db = await import('../../db');
  const reg = await import('../registry');
  const lines = await import('../../lib/lines');
  const made = await lines.addLineToFactory('Line 1');
  await db.updateWorkspace({ ...made, clientName: 'Acme', assets: ['Bagger'] });
  const L = made.id;
  await db.putStudy({ id: 'd1', tool: 'source', name: 'BX-200 manual', workspaceId: L, machine: 'Bagger',
    facts: { source: { name: 'BX-200 manual', named: 'file', fileName: 'BX-200.pdf', kind: 'document', bytes: 1000, at: 5, fileId: 'd1', status: 'ready', machine: 'Bagger', client: 'Acme' }, manual: { docKind: 'manual', pages: PAGES, pageCount: 4, blank: 0 } } as never,
    uses: [], startedAt: 5, createdAt: 5, updatedAt: 5 });
  return { db, reg, L };
}

describe('Luna and a machine’s manual', { timeout: 30_000 }, () => {
  beforeEach(() => { vi.restoreAllMocks(); });
  it('lists the documents on a machine', async () => {
    const { reg } = await seed();
    const r = await reg.runCall(ctx(), call('list_documents', { machine: 'bagger' }), { confirmed: false });
    expect(r.ok && r.says).toMatch(/1 document kept: BX-200 manual \(manual, Bagger, 4 pages\) \[d1\]/);
  });
  it('says what the manual says about speed, with its page — and that it says nothing where it does not', async () => {
    const { reg } = await seed();
    const r = await reg.runCall(ctx(), call('find_in_document', { documentId: 'd1', topic: 'speed' }), { confirmed: false });
    expect(r.ok && r.says).toMatch(/p\.1: .*Maximum speed 120 bags per minute/);
    const n = await reg.runCall(ctx(), call('find_in_document', { documentId: 'd1', words: 'servo drive firmware' }), { confirmed: false });
    expect(n.ok && n.says).toMatch(/says nothing a search finds about “servo drive firmware”/);
  });
  it('drafts the PM list by rule, takes an added task whose words are on its page, and drops one that is not in the manual', async () => {
    const { reg } = await seed();
    const r = await reg.runCall(ctx(), call('draft_pm_list', { documentId: 'd1', add: [
      { task: 'Renew the vacuum pump filter element', every: 12, unit: 'week', oem: 'twelve-week intervals', page: 3, quote: 'Renew the filter element when the gauge reads below 0.6 bar' },
      { task: 'Replace the knife', every: 2000, unit: 'hour', oem: 'every 2000 hours', page: 2, quote: 'Replace the knife every 2000 hours' },
    ] }), { confirmed: false });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    const d = r.data as { tasks: { task: string; by: string; page: number }[]; dropped: string[] };
    expect(d.tasks.map(t => [t.task, t.by, t.page])).toEqual([
      ['Lubricate the main drive chain with ISO VG 68 oil', 'rules', 2], ['Clean the film path and the forming shoulder', 'rules', 2],
      ['Inspect the sealing jaw PTFE tape and replace if marked', 'rules', 2], ['Renew the vacuum pump filter element', 'luna', 3],
    ]);
    expect(d.dropped).toEqual(['“Replace the knife” — its words are not on page 2']);
    expect(r.says).toMatch(/every 500 hours \(the manual: “every 500 operating hours”\), p\.2/);
  });
  it('makes nothing without the person’s word, then a Planned maintenance log on the machine’s line with each task’s interval and page', async () => {
    const { reg, db, L } = await seed();
    const held = await reg.runCall(ctx(), call('make_pm_list', { documentId: 'd1' }), { confirmed: false });
    expect(held.ok).toBe(false);
    expect((await db.listAllStudies()).filter(s => s.tool === 'log')).toHaveLength(0);
    const r = await reg.runCall(ctx(), call('make_pm_list', { documentId: 'd1', leaveOut: ['Clean the film path and the forming shoulder'] }), { confirmed: true });
    expect(r.ok).toBe(true);
    const log = (await db.listAllStudies()).find(s => s.tool === 'log');
    expect(log).toMatchObject({ workspaceId: L, machine: 'Bagger', name: 'Bagger — PM from the manual' });
    const checks = log?.agreed?.log?.checks ?? [];
    expect(log?.agreed?.log?.key).toBe('planned-maintenance');
    expect(checks.map(c => [c.name, c.when, c.where, c.stdHours])).toEqual([
      ['Lubricate the main drive chain with ISO VG 68 oil', { every: 500, unit: 'hour' }, 'Bagger', undefined],
      ['Inspect the sealing jaw PTFE tape and replace if marked', { every: 1, unit: 'week' }, 'Bagger', undefined],
    ]);
    expect(checks[0].criterion).toBe('Done as the manual says — “Lubricate the main drive chain every 500 operating hours with ISO VG 68 oil.” (BX-200 manual, p.2; interval: “every 500 operating hours”)');
  });
  it('a client may read the manual and make nothing', async () => {
    const { reg } = await seed();
    expect((await reg.runCall(ctx({ isSuper: false, level: 'client' }), call('draft_pm_list', { documentId: 'd1' }), { confirmed: false })).ok).toBe(true);
    const w = await reg.runCall(ctx({ isSuper: false, level: 'client' }), call('make_pm_list', { documentId: 'd1' }), { confirmed: true });
    expect(w.ok).toBe(false);
  });
  it('lists the procedures the manual gives as numbered steps, and one with its steps and pages', async () => {
    const { reg } = await seed();
    const all = await reg.runCall(ctx(), call('list_procedures', { documentId: 'd1' }), { confirmed: false });
    expect(all.ok && all.says).toMatch(/2 procedures “BX-200 manual” gives as numbered steps: \[1\] Changing the film reel \(p\.4, 3 steps, 1 warning\) · \[2\] Clearing a jam \(p\.4, 2 steps\)/);
    const one = await reg.runCall(ctx(), call('list_procedures', { documentId: 'd1', procedure: 'film reel' }), { confirmed: false });
    expect(one.ok && one.says).toMatch(/2\. Load the new reel so that it unwinds from the top\. Tighten the expand-collar and re-apply the brake\. \(p\.4\)/);
    expect(one.ok && one.says).toMatch(/WARNING — Keep hands clear of the splice knife\. \(p\.4\)/);
  });
  it('makes nothing without the person’s word, then an SOP on the line — a step a row in the manual’s words with its page, the warning a note, a draft', async () => {
    const { reg, db, L } = await seed();
    const held = await reg.runCall(ctx(), call('make_procedure', { documentId: 'd1', procedure: '1', as: 'sop' }), { confirmed: false });
    expect(held.ok).toBe(false);
    expect((await db.listAllStudies()).filter(s => s.tool === 'doc')).toHaveLength(0);
    const r = await reg.runCall(ctx(), call('make_procedure', { documentId: 'd1', procedure: '1', as: 'sop' }), { confirmed: true });
    expect(r.ok).toBe(true);
    const doc = (await db.listAllStudies()).find(s => s.tool === 'doc');
    expect(doc).toMatchObject({ workspaceId: L, machine: 'Bagger', name: 'Changing the film reel — Bagger', agreed: { doc: { def: 'sop' } } });
    const v = doc?.facts.docValues as Record<string, unknown>;
    expect(v).toMatchObject({ title: 'Changing the film reel', use: 'changeover', where: 'Bagger, Line 1' });
    expect(v.owner).toBeUndefined();
    expect((v.steps as { c: Record<string, string> }[]).map(x => x.c)).toEqual([
      { do: 'Press STOP when the splice mark reaches the splice table', from: 'BX-200 manual, p.4' },
      { do: 'Load the new reel so that it unwinds from the top', how: 'Tighten the expand-collar and re-apply the brake.', from: 'BX-200 manual, p.4' },
      { do: 'Press START and check the first ten bags', from: 'BX-200 manual, p.4' },
    ]);
    expect((doc?.facts.remarks ?? []).map(x => x.text)).toEqual(['From BX-200 manual, p.4: WARNING — Keep hands clear of the splice knife.']);
    expect(r.ok && r.says).toMatch(/It is a DRAFT/);
    /* the same again is refused by name, never a second of one name */
    const again = await reg.runCall(ctx(), call('make_procedure', { documentId: 'd1', procedure: '1', as: 'sop' }), { confirmed: true });
    expect(again.ok).toBe(false);
  });
  it('a work instruction: the step, its further sentences as key points, no reason invented; an unknown procedure asked about; a client refused', async () => {
    const { reg, db } = await seed();
    const r = await reg.runCall(ctx(), call('make_procedure', { documentId: 'd1', procedure: 'Changing the film reel', as: 'instruction' }), { confirmed: true });
    expect(r.ok).toBe(true);
    const doc = (await db.listAllStudies()).find(s => s.tool === 'doc');
    expect(doc?.agreed?.doc?.def).toBe('job-instruction');
    const v = doc?.facts.docValues as Record<string, unknown>;
    expect(v.standard).toBe('BX-200 manual (the maker’s manual), p.4');
    expect((v.steps as { c: Record<string, string> }[])[1].c).toEqual({ step: 'Load the new reel so that it unwinds from the top', keys: 'Tighten the expand-collar and re-apply the brake', from: 'BX-200 manual, p.4' });
    const no = await reg.runCall(ctx(), call('make_procedure', { documentId: 'd1', procedure: 'Greasing', as: 'sop' }), { confirmed: true });
    expect(!no.ok && no.why).toMatch(/has no one procedure called “Greasing” — it gives: \[1\] Changing the film reel/);
    const w = await reg.runCall(ctx({ isSuper: false, level: 'client' }), call('make_procedure', { documentId: 'd1', procedure: '2', as: 'sop' }), { confirmed: true });
    expect(w.ok).toBe(false);
  });
  it('keeps long procedures, qualifications and warnings and does not turn a page of facts into an SOP', async () => {
    const { db, reg } = await seed();
    const { newConversation } = await import('../../colleague/conversation');
    await db.putStudy(newConversation({ id: 'review', at: 12, name: 'Review' }));
    const steps = Array.from({length: 11}, (_, i) => `${i+1}. Check the printed label against sample ${i+1}.`);
    steps[4] += ' Compare the full date code and the whole ingredient list with the approved sample for the current product before recording the outcome.';
    const page = ['5 Checking the packaging', 'Warning: Keep rejected packs separate.', ...steps].join('\n');
    for (const [id, text] of [['checks',page],['facts','The weekly total was 920 good units.']]) {
      await db.putStudy({ id, tool: 'doc', name: id + '.pdf — factory source',
        facts: { docValues: { file: id + '.pdf', text } } as never,
        uses: [], startedAt: 9, createdAt: 9, updatedAt: 9 });
    }
    const run = (sourceId: string) => reg.runCall(ctx({ conversationId: 'review' }),
      call('make_procedure_from_source', { sourceId, as: 'instruction' }), { confirmed: false });
    const ready = await run('checks');
    expect(ready.ok && ready.says).toContain('1 procedure');
    const refused = await run('facts');
    expect(!refused.ok && refused.why).toContain('order of the steps');
    const { outputsOfConversation } = await import('../data');
    const chat = await db.getStudy('review');
    if (!chat) throw Error('Missing conversation');
    const { reports } = outputsOfConversation(chat);
    expect(reports).toHaveLength(1);
    expect(reports?.[0].purpose).toBe('instruction');
    const body = reports?.[0].sections.map(s=>s.text).join(' ');
    for (const line of steps) expect(body).toContain(line+' (p.1)');
    expect(body).toContain('Warning: Keep rejected packs separate.');
  });
  it('a file attached in chat becomes an SOP in the conversation — no machine, each step the file’s words with its page', async () => {
    const { db, reg } = await seed();
    const { newConversation } = await import('../../colleague/conversation');
    await db.putStudy(newConversation({ id: 'chat1', at: 9, name: 'Chat' }));
    await db.putStudy({
      id: 'up1', tool: 'doc', name: 'Reel change.pdf — factory source',
      facts: { docValues: { file: 'Reel change.pdf', text: PAGES[3] } } as never,
      uses: [], startedAt: 9, createdAt: 9, updatedAt: 9,
    });
    const listed = await reg.runCall(ctx(), call('list_procedures', { documentId: 'up1' }), { confirmed: false });
    expect(listed.ok && listed.says).toMatch(/make_procedure_from_source drafts it in this chat/);
    const found = await reg.runCall(ctx(), call('find_in_document', { documentId: 'up1', words: 'splice knife' }), { confirmed: false });
    expect(found.ok && found.says).toMatch(/p\.1/);
    const r = await reg.runCall(ctx({ conversationId: 'chat1' }), call('make_procedure_from_source', { sourceId: 'up1', as: 'sop' }), { confirmed: false });
    expect(r.ok && r.says).toMatch(/SOP from “Reel change\.pdf”/);
    expect(r.ok && r.says).toMatch(/draft in this chat, not on a machine/);
    expect(r.ok && r.says).toMatch(/each step the file’s own words with its page/);
    expect((await db.listAllStudies()).filter(s => s.agreed?.doc?.def === 'sop')).toHaveLength(0);
    const conv = await db.getStudy('chat1');
    const reports = (conv?.facts as { reports?: { title: string; sections: { kind: string; text?: string }[] }[] }).reports ?? [];
    expect(reports[0]?.title).toMatch(/SOP/);
    const process = reports[0]?.sections.find(s => s.kind === 'process');
    expect(process?.text).toMatch(/Press STOP when the splice mark reaches the splice table\.? \(p\.1\)/);
    const missing = await reg.runCall(ctx({ conversationId: 'chat1' }), call('make_procedure_from_source', { sourceId: 'no-such', as: 'sop' }), { confirmed: false });
    expect(missing.ok).toBe(false);
  });
});

