/* CONVERSATIONAL DATA through the capabilities (docs/CONVERSATIONAL-DATA.md), on records in a fake IndexedDB: the line's stops asked by
 * category; "mechanical by shift" answered "cannot be said" with what the stops hold; a graph, percentages, Shift-less, back to the
 * original; a report built section by section with a finding that rests on its result; two files asked between, never picked;
 * a client refused the register's card. */
import { describe, it, expect, beforeEach, vi } from 'vitest';
import 'fake-indexeddb/auto';
import { IDBFactory } from 'fake-indexeddb';
import type { CapCtx } from '../types';

vi.setConfig({ testTimeout: 30_000 });
beforeEach(() => { vi.stubGlobal('indexedDB', new IDBFactory()); vi.resetModules(); });
const fresh = async () => ({ db: await import('../../db'), reg: await import('../registry'), lines: await import('../../lib/lines'), data: await import('../data') });
const call = (name: string, input: unknown) => ({ id: `c-${name}`, name, input });
const T0 = Date.UTC(2026, 10, 2, 8);

async function seed() {
  const f = await fresh();
  const w = await f.lines.addLineToFactory('Line 2');
  await f.db.updateWorkspace({ ...w, clientName: 'Acme Foods' });
  const t = Date.now();
  await f.db.putStudy({ id: 'conv', tool: 'talk', name: 'Talk', facts: { colleague: true, turns: [] } as never, uses: [], startedAt: t, createdAt: t, updatedAt: t });
  const add = (o: Record<string, unknown>) => f.db.addObservation({ id: Math.random().toString(36).slice(2), workspaceId: w.id, category: 'Jam', asset: 'Bagger', startedAt: T0, durationMs: 0, timing: 'stopwatch', count: 1, media: [], createdAt: T0, updatedAt: T0, ...o } as never);
  await add({ category: 'Jam', durationMs: 10 * 60_000 });
  await add({ category: 'Jam', durationMs: 5 * 60_000 });
  await add({ category: 'Film', durationMs: 12 * 60_000, asset: 'Wrapper' });
  await add({ category: 'Label', durationMs: 3 * 60_000 });
  const ctx = (o: Partial<CapCtx> = {}): CapCtx => ({ now: Date.now(), conversationId: 'conv', me: 'Rowland', ...o });
  return { ...f, w, ctx };
}

describe('every source asked one way', () => {
  it('stops by category kept as a result; mechanical by shift cannot be said, and why', async () => {
    const { reg, ctx, w } = await seed();
    const l = await reg.runCall(ctx(), call('list_sources', { lineId: w.id }), { confirmed: false });
    expect(l.ok && l.says).toMatch(new RegExp(`Line 2 — stops — 4 rows \\[stops:${w.id}\\]`));
    const f = await reg.runCall(ctx(), call('source_fields', { source: `stops:${w.id}` }), { confirmed: false });
    expect(f.ok && f.says).toMatch(/shift \(text\): recorded on 0 of 4/);
    expect(f.ok && f.says).toMatch(/no separate downtime classification such as mechanical/);
    const q = await reg.runCall(ctx(), call('query_data', { source: `stops:${w.id}`, title: 'Downtime by category', groupBy: ['category'], measures: [{ op: 'sum', column: 'minutes' }] }), { confirmed: false });
    expect(q.ok && q.says).toMatch(/Downtime by category \[result R\w+\] — from Line 2 — stops: 4 of 4 rows; Jam: 15; Film: 12; Label: 3/);
    const no = await reg.runCall(ctx(), call('query_data', { source: `stops:${w.id}`, title: 'Mechanical by shift', groupBy: ['downtime class', 'shift'], measures: [{ op: 'sum', column: 'minutes' }] }), { confirmed: false });
    expect(no.ok && no.says).toMatch(/This cannot be answered from Line 2 — stops: it holds no “downtime class”.*never put a figure in its place/);
    expect(no.ok && (no.data as { answered: boolean }).answered).toBe(false);
  });

  it('replays one committed report operation after a lost acknowledgement, while a new request can make another copy', async () => {
    const {reg,ctx,db,data} = await seed();
    const savedReports = async () => {
      const chat = await db.getStudy('conv');
      if (!chat) throw new Error('Missing fixture conversation');
      return data.outputsOfConversation(chat).reports;
    };
    const input = {title:'Packing handover',sections:[{kind:'text',heading:'Guide',text:'Check the carton guide.'}]};
    const build = (key:string, id:string) => reg.runCall(ctx({reportOperation:key}),{id,name:'build_report',input},{confirmed:false});
    const replies = await Promise.all([build('turn-one:0','call1'),build('turn-one:0','retry')]);
    expect(replies.every(reply => reply.ok)).toBe(true);
    const again = await build('turn-one:0','fresh-call');
    expect(again.ok && again.says).toContain('Already saved');
    expect(await savedReports()).toHaveLength(1);
    await build('turn-two:0','another');
    expect(await savedReports()).toHaveLength(2);
  });

  it('replays a confirmed finding assignment once and refuses a different line or a read-only user', async () => {
    const {reg,ctx,db,w,lines} = await seed();
    const q = await reg.runCall(ctx(),call('query_data',{source:'stops:'+w.id,title:'Lost minutes by category',groupBy:['category'],measures:[{op:'sum',column:'minutes'}]}),{confirmed:false});
    if (!q.ok) throw new Error(q.why);
    const resultId = (q.data as {resultId:string}).resultId;
    const assign = (id:string, confirmed:boolean, lineId?:string, readOnly=false) => reg.runCall(ctx({actionOperation:'request-one:0',level:readOnly?'client':'owner'}),
      {id,name:'assign_action',input:{what:'Check the infeed',owner:'Priya',resultId,...(lineId?{lineId}:{})}},{confirmed});
    const dated = (due:string) => reg.previewCall(ctx(),{id:'dated',name:'assign_action',input:{what:'Check the infeed',owner:'Priya',resultId,due}});
    expect((await dated('2028-02-29')).ok).toBe(true);
    expect((await dated('2027-02-29')).ok).toBe(false);
    expect((await dated('2026-04-31')).ok).toBe(false);
    expect((await assign('a',false)).ok).toBe(false);
    expect((await assign('a',true,undefined,true)).ok).toBe(false);
    const other=await lines.addLineToFactory('Other fixture line');
    expect((await assign('a',true,other.id)).ok).toBe(false);
    expect(await db.listAllPaceTodos()).toHaveLength(0);
    expect((await assign('a',true)).ok).toBe(true);
    expect((await assign('b',true)).ok).toBe(true);
    const saved=await db.listAllPaceTodos();
    expect(saved).toHaveLength(1);
    expect(saved[0]).toMatchObject({what:'Check the infeed',who:'Priya',workspaceId:w.id,sources:expect.arrayContaining([expect.objectContaining({kind:'result',id:resultId})])});
  });

  it('a graph, then percentages, then a category out, then back to the original — each a version', async () => {
    const { reg, ctx, w, db } = await seed();
    const q = await reg.runCall(ctx(), call('query_data', { source: `stops:${w.id}`, title: 'Downtime by category', groupBy: ['category'], measures: [{ op: 'sum', column: 'minutes' }] }), { confirmed: false });
    const resultId = q.ok ? (q.data as { resultId: string }).resultId : '';
    const c = await reg.runCall(ctx(), call('make_chart', { resultId, type: 'column', title: 'Downtime by category' }), { confirmed: false });
    expect(c.ok && c.says).toMatch(/v1 — column chart of “Downtime by category”: Jam 15, Film 12, Label 3/);
    const chartId = c.ok ? (c.data as { chartId: string }).chartId : '';
    const p = await reg.runCall(ctx(), call('refine_chart', { chartId, percent: true }), { confirmed: false });
    expect(p.ok && p.says).toMatch(/v2 — percentages: Jam 50%, Film 40%, Label 10%/);
    const x = await reg.runCall(ctx(), call('refine_chart', { chartId, exclude: ['Label'] }), { confirmed: false });
    expect(x.ok && x.says).toMatch(/v3 — left out Label: Jam 55.6%, Film 44.4%/);
    const b = await reg.runCall(ctx(), call('refine_chart', { chartId, back: 'original' }), { confirmed: false });
    expect(b.ok && b.says).toMatch(/v4 — back to the original .*: Jam 15, Film 12, Label 3/);
    expect(b.ok && b.refs[0]).toMatchObject({ kind: 'chart', id: `${chartId}@4` });
    const facts = (await db.getStudy('conv'))?.facts as unknown as { charts: { versions: unknown[] }[]; results: unknown[] };
    expect([facts.charts[0].versions.length, facts.results.length]).toEqual([4, 1]);
    expect((await reg.runCall(ctx(), call('make_chart', { resultId: 'R-none' }), { confirmed: false })).ok).toBe(false);
  });

  it('a report built progressively: the chart, a finding on its result, a recommendation, a summary with a figure it does not hold flagged', async () => {
    const { reg, ctx, w } = await seed();
    const q = await reg.runCall(ctx(), call('query_data', { source: `stops:${w.id}`, title: 'Downtime by category', groupBy: ['category'], measures: [{ op: 'sum', column: 'minutes' }] }), { confirmed: false });
    const R = q.ok ? (q.data as { resultId: string }).resultId : '';
    const c = await reg.runCall(ctx(), call('make_chart', { resultId: R }), { confirmed: false });
    const C = c.ok ? (c.data as { chartId: string }).chartId : '';
    const a = await reg.runCall(ctx(), call('build_report', { title: 'Line 2 downtime', op: 'add', section: { kind: 'chart', heading: 'Where the time goes', chartId: C } }), { confirmed: false });
    expect(a.ok && a.says).toMatch(/Started the report “Line 2 downtime”/);
    const D = a.ok ? (a.data as { reportId: string }).reportId : '';
    const f1 = await reg.runCall(ctx(), call('build_report', { reportId: D, op: 'add', section: { kind: 'finding', heading: 'Jams lead', text: 'Jams cost 15 minutes, 50% of the 30 recorded.', evidence: [R] } }), { confirmed: false });
    expect(f1.ok && f1.says).not.toMatch(/Check this/);
    const noEv = await reg.runCall(ctx(), call('build_report', { reportId: D, op: 'add', section: { kind: 'finding', heading: 'x', text: 'Film is worse.' } }), { confirmed: false });
    expect(noEv.ok).toBe(false);
    const s = await reg.runCall(ctx(), call('build_report', { reportId: D, op: 'add', after: 'start', section: { kind: 'summary', heading: 'Executive summary', text: 'The line lost 30 minutes, 45 of them to jams.', evidence: [R] } }), { confirmed: false });
    expect(s.ok && s.says).toMatch(/45 not in its results, marked Check this/);
    const rec = await reg.runCall(ctx(), call('build_report', { reportId: D, op: 'add', section: { kind: 'recommendation', heading: 'Next', text: 'Time the bagger jams for a week.', by: 'luna' } }), { confirmed: false });
    expect(rec.ok && rec.says).toMatch(/4 sections: Executive summary \[S\w+, summary\]; Where the time goes \[S\w+, chart\]; Jams lead \[S\w+, finding\]; Next \[S\w+, recommendation\]/);
    const deck = await reg.runCall(ctx(), call('build_report', { reportId: D, form: 'presentation' }), { confirmed: false });
    expect(deck.ok && deck.says).toMatch(/presentation “Line 2 downtime” .* v6, 4 sections/);
    const st = await reg.runCall(ctx(), call('outputs_state', {}), { confirmed: false });
    expect(st.ok && st.says).toMatch(/Presentation D\w+ v6: “Line 2 downtime” — Executive summary \[S\w+, summary, CHECK THIS\]/);
  });

  it('a whole report in ONE call: its sections together, in order, each checked as one added alone is — and one that cannot be added keeps nothing', async () => {
    const { reg, ctx, w } = await seed();
    const q = await reg.runCall(ctx(), call('query_data', { source: `stops:${w.id}`, title: 'Downtime by category', groupBy: ['category'], measures: [{ op: 'sum', column: 'minutes' }] }), { confirmed: false });
    const R = q.ok ? (q.data as { resultId: string }).resultId : '';
    const c = await reg.runCall(ctx(), call('make_chart', { resultId: R }), { confirmed: false });
    const C = c.ok ? (c.data as { chartId: string }).chartId : '';
    const sections = [
      { kind: 'summary', heading: 'Executive summary', text: 'The line lost 30 minutes, 45 of them to jams.', evidence: [R] },
      { kind: 'chart', heading: 'Where the time goes', chartId: C },
      { kind: 'finding', heading: 'Jams lead', text: 'Jams cost 15 minutes, 50% of the 30 recorded.', evidence: [R] },
      { kind: 'recommendation', heading: 'Next', text: 'Time the bagger jams for a week.', by: 'luna' },
    ];
    const one = await reg.runCall(ctx(), call('build_report', { title: 'Line 2 downtime', sections }), { confirmed: false });
    expect(one.ok && one.says).toMatch(/Started the report “Line 2 downtime”/);
    expect(one.ok && one.says).toMatch(/4 sections: Executive summary \[S\w+, summary\]; Where the time goes \[S\w+, chart\]; Jams lead \[S\w+, finding\]; Next \[S\w+, recommendation\]/);
    /* the figure no result holds is marked exactly as it is when the section is added alone */
    expect(one.ok && one.says).toMatch(/45 not in its results, marked Check this/);
    const st = await reg.runCall(ctx(), call('outputs_state', {}), { confirmed: false });
    expect(st.ok && st.says).toMatch(/Report D\w+ v\d+: “Line 2 downtime” — Executive summary \[S\w+, summary, CHECK THIS\]/);
    /* a finding with nothing it rests on refuses the whole call — and no second report was started */
    const bad = await reg.runCall(ctx(), call('build_report', { title: 'Another', sections: [{ kind: 'text', heading: 'A note', text: 'Fine.' }, { kind: 'finding', heading: 'x', text: 'Film is worse.' }] }), { confirmed: false });
    expect(bad.ok).toBe(false);
    if (!bad.ok) expect(bad.why).toMatch(/^Section 2 \(“x”\): .*Nothing was added/);
    const after = await reg.runCall(ctx(), call('outputs_state', {}), { confirmed: false });
    expect(after.ok && after.says).not.toMatch(/Another/);
    /* what is not a section is refused before anything runs */
    const shape = await reg.runCall(ctx(), call('build_report', { title: 'x', sections: [{ heading: 'No kind' }] }), { confirmed: false });
    expect(shape.ok).toBe(false);
    if (!shape.ok) expect(shape.why).toMatch(/Section 1 needs its kind and heading/);
    /* and more may still be added to it one at a time, as before */
    const D = one.ok ? (one.data as { reportId: string }).reportId : '';
    const more = await reg.runCall(ctx(), call('build_report', { reportId: D, sections: [{ kind: 'text', heading: 'Sources', text: 'The stops timed on Line 2.' }] }), { confirmed: false });
    expect(more.ok && more.says).toMatch(/5 sections: .*Sources \[S\w+, text\]/);
  });

  it('two files asked between, never picked; named by card; a client refused it', async () => {
    const { reg, ctx, data, w } = await seed();
    const a = await data.registerFile(ctx(), { fileId: 'wb-1', fileName: 'packing line 1 downtime.xlsx', kind: 'workbook', bytes: 10, status: 'ready', sheets: [{ name: 'Downtime', rows: 9, columns: [{ name: 'Reason', type: 'text' }] }], lineId: w.id });
    await data.registerFile(ctx(), { fileId: 'wb-2', fileName: 'packing line 2 downtime.xlsx', kind: 'workbook', bytes: 10, status: 'ready' });
    expect((await data.registerFile(ctx(), { fileId: 'wb-1', fileName: 'packing line 1 downtime.xlsx', kind: 'workbook', bytes: 10, status: 'ready' }))?.id).toBe(a?.id);   /* found, never doubled */
    const r = await reg.runCall(ctx(), call('resolve_source', { words: 'the packing line downtime workbook' }), { confirmed: false });
    expect(r.ok && r.says).toMatch(/More than one file could be meant.*Ask which, naming each — never pick one/);
    const n = await reg.runCall(ctx(), call('name_source', { sourceId: a?.id, name: 'BrilloPak Speed Trials', suggested: true, description: 'Speed trials by product' }), { confirmed: true });
    expect(n.ok && n.says).toMatch(/“BrilloPak Speed Trials” \(name suggested by Luna\) — packing line 1 downtime.xlsx/);
    const one = await reg.runCall(ctx(), call('resolve_source', { words: 'open BrilloPak speed trials' }), { confirmed: false });
    expect(one.ok && (one.data as { id: string }).id).toBe(a?.id);
    expect((await reg.runCall(ctx({ level: 'client' }), call('name_source', { sourceId: a?.id, name: 'X' }), { confirmed: true })).ok).toBe(false);
    const away = await reg.runCall(ctx(), call('query_data', { source: a?.id, title: 't', measures: [{ op: 'count' }] }), { confirmed: false });
    expect(away.ok && away.says).toMatch(/was read on another device and its file was not kept for your other devices.*Attach it here once.*Nothing can be said of its figures until then/);
  });
});

/* A LINKED FILE READ AGAIN AND AGAIN (22 November, the review of G2b): every reading is a record of its own — and they are ONE file
 * wherever files are listed or matched. */
describe('the register: a linked file is one file, however many times it has been read', () => {
  const DAY = 86_400_000;
  const link = (hash: string, url = 'https://1drv.ms/x/shift') => ({ kind: 'link' as const, url, service: 'onedrive' as const, said: 'OneDrive', host: '1drv.ms', path: 'shift report.xlsx', hash, modifiedAt: 0, checkedAt: 0 });
  const reading = (i: number, o: Record<string, unknown> = {}) => ({ fileId: `wb-shift-${i}`, fileName: 'shift report.xlsx', kind: 'workbook' as const, bytes: 10 + i, status: 'ready' as const, origin: link(`h${i}`), ...o });

  it('refuses a pending version when its exact parent moved, went into the bin or changed link', async () => {
    const { data, db, ctx } = await seed();
    const source = await data.registerFile(ctx(),reading(0,{client:'Mill'}));
    if (!source) throw new Error('Fixture workbook missing');
    await data.registerFile(ctx(),reading(1,{client:'Mill'}));
    const next = reading(2,{client:'Mill',versionOf:source.id,expected:{source,lineClient:''}});
    for (const change of [{client:'Foundry'},{inBinAt:T0},{origin:link('new','https://1drv.ms/x/elsewhere')}]) {
      await db.patchStudy(source.id,s=>({facts:{...s.facts,source:{...source.facts,...change}} as never}));
      await expect(data.registerFile(ctx(),next)).rejects.toThrow(/Source access changed/);
      expect((await data.allSources()).some(x=>x.facts.fileId===next.fileId)).toBe(false);
    }
    await db.patchStudy(source.id,s=>({facts:{...s.facts,source:source.facts} as never}));
    expect((await data.registerFile(ctx(),next))?.facts.client).toBe('Mill');
  });

  it('thirteen readings of one link are ONE file to list_sources and to resolve_source — and the customer’s other file is still said', async () => {
    const { data, reg, ctx } = await seed();
    vi.useFakeTimers({ toFake: ['Date'] });
    try {
      vi.setSystemTime(T0);
      await data.registerFile(ctx(), { fileId: 'wb-pm', fileName: 'product master.xlsx', kind: 'workbook', bytes: 10, status: 'ready' });
      for (let i = 0; i < 13; i += 1) { vi.setSystemTime(T0 + (i + 1) * DAY); await data.registerFile(ctx(), reading(i)); }
      expect(await data.allSources()).toHaveLength(14);
      const l = await reg.runCall(ctx(), call('list_sources', {}), { confirmed: false });
      expect(l.ok).toBe(true);
      if (!l.ok) return;
      expect(l.says).toMatch(/^2 files in the register: /);
      expect(l.says.split('“Shift Report”').length - 1).toBe(1);
      expect(l.says).toContain('“Product Master”');
      expect(l.says).toContain('(12 earlier readings of linked files kept as read — resolve_source with a date finds one.)');
      expect((l.data as { files: { id: string; name: string }[] }).files.map(f => f.name)).toEqual(['Shift Report', 'Product Master']);
      const none = await reg.runCall(ctx(), call('resolve_source', { words: 'the yield file' }), { confirmed: false });
      expect(none.ok && none.says).toContain('there are 2 files: “Shift Report”, “Product Master”');
      /* a name means the newest reading; nothing to ask between */
      const one = await reg.runCall(ctx(), call('resolve_source', { words: 'the shift report' }), { confirmed: false });
      expect(one.ok && (one.data as { match: string; id?: string })).toMatchObject({ match: 'one', id: (await data.allSources())[0].id });
    } finally { vi.useRealTimers(); }
  });

  it('orders successive readings of one linked file within a single millisecond', async () => {
    const { data, ctx } = await seed();
    const { earlierReadings } = await import('../../lib/data/sources');
    vi.useFakeTimers({toFake:['Date']});
    try {
      const at = Date.UTC(2026, 11, 23, 12);
      vi.setSystemTime(at);
      const first = await data.registerFile(ctx(), reading(0, {client:'Mill'}));
      const second = await data.registerFile(ctx(), reading(1, {client:'Mill'}));
      if (!first || !second) throw new Error('Missing linked reading');
      expect([...earlierReadings([first,second])]).toEqual([first.id]);
      const third = await data.registerFile(ctx(), reading(2, {versionOf:first.id}));
      const other = await data.registerFile(ctx(), reading(3, {client:'Other'}));
      const duplicate = await data.registerFile(ctx(), reading(2, {client:'Mill'}));
      if (!third || !other) throw new Error('Missing later reading');
      expect(duplicate?.id).toBe(third.id);
      expect([first.at,second.at,third.at,other.at]).toEqual([at,at,at,at]);
      expect([...earlierReadings([second,first,other,third])].sort()).toEqual([first.id,second.id].sort());
      expect((await data.allSources()).filter(x=>x.facts.client==='Mill').map(x=>x.id)).toEqual([third.id,second.id,first.id]);
    } finally { vi.useRealTimers(); }
  });

  it('a newer version is matched to its file by whose the file IS: a link connected on a line, with no customer written on it', async () => {
    const { data, db, w, ctx } = await seed();
    const first = await data.registerFile(ctx(), reading(0, { lineId: w.id }));
    expect(first?.facts.client).toBe('Acme Foods');
    /* as a record made before files carried a customer: named by the person, on its line, no customer of its own */
    await db.patchStudy(first?.id as string, cur => { const { client: _c, ...sf } = (cur.facts as unknown as { source: Record<string, unknown> }).source; void _c; return { name: 'Weekly shift report', facts: { ...cur.facts, source: { ...sf, name: 'Weekly shift report', named: 'person', description: 'what each shift made against plan' } } as never }; });
    /* its newer version, read with the customer said (colleague/keepUp hands on whose it is by rule) and on no line */
    const second = await data.registerFile(ctx(), reading(1, { client: 'Acme Foods' }));
    expect(second?.facts).toMatchObject({ name: 'Weekly shift report', named: 'person', description: 'what each shift made against plan' });
    /* written as the version before is written — so the two are one file wherever they are listed — and placed where it is placed */
    expect(second?.facts.client ?? '').toBe('');
    expect(second?.lineId).toBe(w.id);
    const { earlierReadings } = await import('../../lib/data/sources');
    expect([...earlierReadings(await data.allSources())]).toEqual([first?.id]);
    expect((await data.sourcesInHand()).map(x => x.id).sort()).toEqual([first?.id, second?.id].sort());
  });

  it('…and by the record handed in: a file that is no one’s stays no one’s when its newer version is read with a customer in hand', async () => {
    const { data, db, lines, ctx } = await seed();
    const other = await lines.addLineToFactory('Line 9');
    await db.updateWorkspace({ ...other, clientName: 'Cobb Foods' });
    const { setActiveClient } = await import('../../lib/activeClient');
    /* connected with every customer shown and no line: asked of nobody here — written as no one's */
    const first = await data.registerFile(ctx(), reading(0));
    await db.patchStudy(first?.id as string, cur => { const { client: _c, ...sf } = (cur.facts as unknown as { source: Record<string, unknown> }).source; void _c; return { facts: { ...cur.facts, source: sf } as never }; });
    setActiveClient('Cobb Foods');
    try {
      const second = await data.registerFile(ctx(), reading(1, { versionOf: first?.id }));
      expect(second?.facts.client ?? '').toBe('');
      expect(second?.lineId).toBeUndefined();
      /* without the record handed in it would have been Cobb's — a new file of the customer in hand, as a first connection is */
      const third = await data.registerFile(ctx(), reading(2, { origin: link('h2', 'https://1drv.ms/x/another') }));
      expect(third?.facts.client).toBe('Cobb Foods');
    } finally { setActiveClient(''); }
  });
});

/* A RATE AND A SHARE IN THE QUESTION ITSELF (22 November, lib/workbook/derive — docs/LUNA-ANALYSIS.md A3): asked through the
 * capability as the gateway asks it; said as what each is; and every figure of it the app's own in her answer, with no work_out. */
describe('figures derived from the measures, through query_data', () => {
  it('each category’s share of the minutes and its minutes a stop — one question, said as percentages and rates, checked as the app’s', async () => {
    const { reg, w, ctx } = await seed();
    const r = await reg.runCall(ctx(), call('query_data', {
      source: `stops:${w.id}`, title: 'Minutes by category, with shares', groupBy: ['category'],
      measures: [{ op: 'sum', column: 'minutes' }, { op: 'count' }],
      derive: [{ as: 'share of the minutes', op: 'share', a: 0 }, { as: 'minutes a stop', op: 'ratio', a: 0, b: 1 }],
    }), { confirmed: false });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    /* Jam 10 + 5 = 15 of 30 over 2 stops; Film 12 of 30 over 1; Label 3 of 30 over 1 */
    expect(r.says).toContain('Jam: 15, 2, 50%, 7.5; Film: 12, 1, 40%, 12; Label: 3, 1, 10%, 3.');
    expect(r.says).toContain('Totals: sum of minutes 30, rows 4, share of the minutes 100%, minutes a stop 7.5.');
    expect(r.says).toContain('“share of the minutes” is each group’s “sum of minutes” as a share of the total over EVERY matched row — not only the groups shown.');
    const { checkFigures } = await import('../../colleague/figureCheck');
    const answer = 'Jam is 50% of the lost time at 7.5 minutes a stop; Film is 40% (12 minutes in one stop) and Label 10%.';
    expect(checkFigures(answer, [{ says: r.says, data: r.data }], [])).toMatchObject({ unsure: [] });
    /* …and a share that is NOT the app's is still found out */
    expect(checkFigures('Jam is 56% of the lost time.', [{ says: r.says, data: r.data }], []).unsure).toEqual(['56%']);
  });

  it('cut to the biggest: its share is of every row; ordered by a derived figure; and a question that cannot be worked says how to ask', async () => {
    const { reg, w, ctx } = await seed();
    const top = await reg.runCall(ctx(), call('query_data', { source: `stops:${w.id}`, title: 'The biggest', groupBy: ['category'], measures: [{ op: 'sum', column: 'minutes' }], derive: [{ as: 'share', op: 'share', a: 0 }], limit: 1 }), { confirmed: false });
    expect(top.ok && top.says).toContain('Jam: 15, 50%; … 2 more groups not shown. Totals (of all 3 groups): sum of minutes 30, share 100%.');
    const byRate = await reg.runCall(ctx(), call('query_data', { source: `stops:${w.id}`, title: 'Longest a stop first', groupBy: ['category'], measures: [{ op: 'sum', column: 'minutes' }, { op: 'count' }], derive: [{ as: 'minutes a stop', op: 'ratio', a: 0, b: 1 }], order: { by: 2, desc: true } }), { confirmed: false });
    expect(byRate.ok && byRate.says).toContain('Film: 12, 1, 12; Jam: 15, 2, 7.5; Label: 3, 1, 3.');
    const bad = await reg.runCall(ctx(), call('query_data', { source: `stops:${w.id}`, title: 'x', measures: [{ op: 'sum', column: 'minutes' }], derive: [{ as: 'x', op: 'divide', a: 0 }] }), { confirmed: false });
    expect(bad.ok).toBe(false);
    if (!bad.ok) expect(bad.why).toMatch(/^derive is up to four of \{ as, op, a, b\? \}/);
    const none = await reg.runCall(ctx(), call('query_data', { source: `stops:${w.id}`, title: 'x', groupBy: ['category'], measures: [{ op: 'avg', column: 'minutes' }], derive: [{ as: 'share', op: 'share', a: 0 }] }), { confirmed: false });
    expect(none.ok).toBe(false);
    if (!none.ok) expect(none.why).toContain('a share is of something added up or counted — “avg of minutes” is neither');
    const order = await reg.runCall(ctx(), call('query_data', { source: `stops:${w.id}`, title: 'x', groupBy: ['category'], measures: [{ op: 'sum', column: 'minutes' }], order: { by: 3 } }), { confirmed: false });
    expect(order.ok).toBe(false);
  });
});

/* A PART OF A DATE, AND THE SHIFT BY THE CLOCK (22 November, lib/workbook/parts, lib/data/datasets — docs/LUNA-ANALYSIS.md A2): asked
 * through the capability as the gateway asks it. The four stops all began at 08:00 UTC on Monday 2 November 2026; what day and shift
 * that is on THIS machine's clock is worked here by the clock itself, so the test is true in any zone. */
describe('a part of a date and the shift by the clock, through query_data', () => {
  const SH = [{ name: 'Days', start: '06:00', end: '14:00' }, { name: 'Lates', start: '14:00', end: '22:00' }, { name: 'Nights', start: '22:00', end: '06:00' }];
  const WD = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'][new Date(T0).getDay()];

  it('“which day of the week?” is asked in the question itself — and what cannot be worked says how to ask', async () => {
    const { reg, w, ctx } = await seed();
    const day = await reg.runCall(ctx(), call('query_data', { source: `stops:${w.id}`, title: 'Minutes by day of the week', parts: [{ as: 'weekday', column: 'day', part: 'weekday' }], groupBy: ['weekday'], measures: [{ op: 'sum', column: 'minutes' }, { op: 'count' }] }), { confirmed: false });
    expect(day.ok && day.says).toMatch(/Minutes by day of the week \[result R\w+\] — from Line 2 — stops: 4 of 4 rows; /);
    expect(day.ok && day.says).toContain(`${WD}: 30, 4.`);
    const bad = await reg.runCall(ctx(), call('query_data', { source: `stops:${w.id}`, title: 'x', parts: [{ as: 'x', column: 'day', part: 'fortnight' }], measures: [{ op: 'count' }] }), { confirmed: false });
    expect(bad.ok).toBe(false);
    if (!bad.ok) expect(bad.why).toMatch(/^parts is up to four of \{ as, column, part \}/);
    /* an hour is never taken from a day — and she is told the table holds the hour itself */
    const hour = await reg.runCall(ctx(), call('query_data', { source: `stops:${w.id}`, title: 'x', parts: [{ as: 'h', column: 'day', part: 'hour' }], groupBy: ['h'], measures: [{ op: 'count' }] }), { confirmed: false });
    expect(hour.ok).toBe(false);
    if (!hour.ok) expect(hour.why).toMatch(/“day” holds days with no time of day — an hour cannot be taken from it; this source holds “hour” itself/);
  });

  it('downtime by shift: “cannot be said” on a line with no shift times — and a figure, by the clock, once the line has them', async () => {
    const { reg, db, w, ctx } = await seed();
    const ask = () => reg.runCall(ctx(), call('query_data', { source: `stops:${w.id}`, title: 'Downtime by shift', groupBy: ['clock shift'], measures: [{ op: 'sum', column: 'minutes' }] }), { confirmed: false });
    const no = await ask();
    expect(no.ok && (no.data as { answered?: boolean }).answered).toBe(false);
    expect(no.ok && no.says).toMatch(/it holds no “clock shift”.*the line has no shift times set/);
    const line = await db.getWorkspace(w.id);
    if (!line) throw new Error('the line is not there');
    await db.updateWorkspace({ ...line, shifts: SH });
    const { shiftAtTime } = await import('../../lib/shifts');
    const yes = await ask();
    expect(yes.ok && yes.says).toMatch(/Downtime by shift \[result R\w+\] — from Line 2 — stops: 4 of 4 rows; /);
    expect(yes.ok && yes.says).toContain(`${shiftAtTime(SH, T0)}: 30.`);
    const f = await reg.runCall(ctx(), call('source_fields', { source: `stops:${w.id}` }), { confirmed: false });
    expect(f.ok && f.says).toMatch(/clock shift \(text\): recorded on 4 of 4, worked out as when the stop began, against the line’s own shift times \(Days 06:00–14:00 · Lates 14:00–22:00 · Nights 22:00–06:00\)/);
    expect(f.ok && f.says).toMatch(/“clock shift” and “shift day” are WORKED OUT, not what a person said/);
  });
});

/* THE TOP FEW WITHIN EACH GROUP, AND A CONDITION ON A GROUP'S FIGURE (22 November, lib/workbook/groups — docs/LUNA-ANALYSIS.md A6):
 * asked through the capability, and SAID so that every block is read. The seed: the Bagger's Jam 10 + 5 and Label 3; the Wrapper's
 * Film 12 — 30 minutes in four stops. */
describe('the top few within each group, through query_data', () => {
  it('“the top reason on each machine” — every machine on its own line with its top one, the rest of each brought together', async () => {
    const { reg, w, ctx } = await seed();
    const r = await reg.runCall(ctx(), call('query_data', { source: `stops:${w.id}`, title: 'Top reason by machine', groupBy: ['machine', 'category'], measures: [{ op: 'sum', column: 'minutes' }], top: { n: 1 } }), { confirmed: false });
    expect(r.ok && r.says).toContain('4 of 4 rows; Bagger — Jam: 15; (1 other): 3 | Wrapper — Film: 12. Totals: sum of minutes 30.');
    expect(r.ok && r.says).toMatch(/Within each “machine” the 1 largest “category” by “sum of minutes” are shown/);
    const bad = await reg.runCall(ctx(), call('query_data', { source: `stops:${w.id}`, title: 'x', groupBy: ['machine', 'category'], measures: [{ op: 'sum', column: 'minutes' }], top: { n: 99 } }), { confirmed: false });
    expect(bad.ok).toBe(false);
    if (!bad.ok) expect(bad.why).toMatch(/^top is \{ n \} with exactly two things grouped by/);
  });

  it('“which categories cost more than ten minutes?” — the two that did; the result says it shows fewer than there are, so no share is taken of the ones shown', async () => {
    const { reg, w, ctx } = await seed();
    const r = await reg.runCall(ctx(), call('query_data', { source: `stops:${w.id}`, title: 'Over ten minutes', groupBy: ['category'], measures: [{ op: 'sum', column: 'minutes' }], having: [{ of: 0, op: 'gt', value: 10 }] }), { confirmed: false });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.says).toContain('Jam: 15; Film: 12; … 1 more group not shown. Totals (of all 3 groups): sum of minutes 30.');
    expect(r.says).toContain('Only the groups with “sum of minutes” more than 10 are shown: 2 of 3.');
    const { checkFigures } = await import('../../colleague/figureCheck');
    /* 15 of the 27 shown is 56% — not the app's; 15 of the 30 in all is 50% — the app's */
    expect(checkFigures('Jam is 56% of the lost time.', [{ says: r.says, data: r.data }], []).unsure).toEqual(['56%']);
    expect(checkFigures('Jam is 50% of the 30 minutes lost.', [{ says: r.says, data: r.data }], [])).toMatchObject({ unsure: [] });
    const bad = await reg.runCall(ctx(), call('query_data', { source: `stops:${w.id}`, title: 'x', groupBy: ['category'], measures: [{ op: 'sum', column: 'minutes' }], having: [{ of: 0, op: 'over', value: 10 }] }), { confirmed: false });
    expect(bad.ok).toBe(false);
    if (!bad.ok) expect(bad.why).toMatch(/^having is up to three of/);
  });
});

/* WHAT THE REVIEW OF 22 NOVEMBER FOUND BEFORE THIS SHIPPED, through the capabilities — each kept as a test. */
describe('a result asked again by the app’s own code (a join’s side in full, a report refreshed)', () => {
  it('only a plain question can be asked again — a kept variance or change is handed back as it is, never a crash', async () => {
    const { data, w, ctx } = await seed();
    const no = await data.askSource(ctx(), `stops:${w.id}`, undefined, { variance: { plan: 'x' } } as never);
    expect(no).toEqual({ ok: false, why: 'it is not a plain question of a source, so it cannot be asked again as it stands' });
    const kept = { id: 'R1', title: 'Variance', at: 0, query: { variance: {} }, source: { kind: 'dataset' as const, id: `stops:${w.id}`, name: 'x' }, result: { sheet: 'x', rowsScanned: 0, rowsMatched: 0, groups: [], groupsTotal: 80, totals: [], measures: [], groupBy: [], skipped: [], notes: [] } };
    expect(await data.wholeResult(ctx(), kept)).toBe(kept);
  });

  it('a side cut by the usual limit is asked again in full; one that asked for its top few stays as asked; another customer’s is never read again', async () => {
    const { data, db, reg, lines, w, ctx } = await seed();
    /* thirty reasons on the line, a minute each — beside the seed's three */
    for (let i = 0; i < 30; i += 1) await db.addObservation({ id: `x${i}`, workspaceId: w.id, category: `Reason ${String(i + 1).padStart(2, '0')}`, asset: 'Sealer', startedAt: T0, durationMs: 60_000, timing: 'stopwatch', count: 1, media: [], createdAt: T0, updatedAt: T0 } as never);
    const ask = async (limit?: number) => {
      const r = await reg.runCall(ctx(), call('query_data', { source: `stops:${w.id}`, title: 'By reason', groupBy: ['category'], measures: [{ op: 'sum', column: 'minutes' }], ...(limit ? { limit } : {}) }), { confirmed: false });
      const id = r.ok ? (r.data as { resultId: string }).resultId : '';
      return (await data.resultsOfConversation(ctx())).get(id);
    };
    const usual = await ask();
    if (!usual) throw new Error('no result kept');
    expect([usual.result.groups.length, usual.result.groupsTotal]).toEqual([25, 33]);
    expect((await data.wholeResult(ctx(), usual)).result.groups).toHaveLength(33);
    /* "the top ten" was the question — it stays ten */
    const ten = await ask(10);
    if (!ten) throw new Error('no result kept');
    expect((await data.wholeResult(ctx(), ten)).result.groups).toHaveLength(10);
    /* the line is Acme's (the seed): with another customer in hand its records are not read again — the kept result stands */
    const other = await lines.addLineToFactory('Line B');
    await db.updateWorkspace({ ...other, clientName: 'Brook Dairy' });
    (await import('../../lib/activeClient')).setActiveClient('Brook Dairy');
    expect((await data.wholeResult(ctx(), usual)).result.groups).toHaveLength(25);
    (await import('../../lib/activeClient')).setActiveClient('Acme Foods');
    expect((await data.wholeResult(ctx(), usual)).result.groups).toHaveLength(33);
  });

  it('build_report: `op: add` with the sections given together means those sections', async () => {
    const { reg, ctx } = await seed();
    const r = await reg.runCall(ctx(), call('build_report', { title: 'Notes', op: 'add', sections: [{ kind: 'text', heading: 'One', text: 'First.' }, { kind: 'text', heading: 'Two', text: 'Second.' }] }), { confirmed: false });
    expect(r.ok && r.says).toMatch(/2 sections: One \[S\w+, text\]; Two \[S\w+, text\]/);
  });
});

describe('a chat sees only its files — a Luna project sees its library too (24 November)', () => {
  it('another chat’s file is not listed and not read', async () => {
    const { data, db, reg, ctx } = await seed();
    const { newConversation } = await import('../../colleague/conversation');
    await db.putStudy(newConversation({ id: 'other', at: 1, name: 'Other' }));
    const secret = await data.registerFile(ctx({ conversationId: 'other' }), { fileId: 'wb-secret', fileName: 'secret.xlsx', kind: 'workbook', bytes: 10, status: 'ready' });
    await data.registerFile(ctx(), { fileId: 'wb-mine', fileName: 'mine.xlsx', kind: 'workbook', bytes: 10, status: 'ready' });
    const l = await reg.runCall(ctx(), call('list_sources', {}), { confirmed: false });
    expect(l.ok && l.says).toContain('“Mine”');
    expect(l.ok && l.says).not.toContain('“Secret”');
    const q = await reg.runCall(ctx(), call('query_data', { source: secret?.id, title: 't', measures: [{ op: 'count' }] }), { confirmed: false });
    expect(q.ok).toBe(false);
    if (!q.ok) expect(q.why).toMatch(/not in this chat/);
  });

  it('a chat in a Luna project can use the project’s library, not another project’s', async () => {
    const { data, db, reg, ctx } = await seed();
    const { newConversation } = await import('../../colleague/conversation');
    const { newLunaFolder } = await import('../../colleague/lunaFolder');
    await db.putStudy(newLunaFolder({ id: 'p1', at: 1, name: 'Line 7', client: 'Acme Foods' }));
    await db.putStudy(newLunaFolder({ id: 'p2', at: 1, name: 'Other', client: 'Acme Foods' }));
    await db.putStudy(newConversation({ id: 'in-p', at: 2, name: 'In', folderId: 'p1', client: 'Acme Foods' }));
    const lib = await data.registerFile(ctx({ conversationId: 'in-p' }), { fileId: 'wb-lib', fileName: 'project.xlsx', kind: 'workbook', bytes: 10, status: 'ready', folderId: 'p1' });
    const other = await data.registerFile(ctx({ conversationId: 'other' }), { fileId: 'wb-p2', fileName: 'elsewhere.xlsx', kind: 'workbook', bytes: 10, status: 'ready', folderId: 'p2' });
    await db.putStudy(newConversation({ id: 'sib', at: 3, name: 'Sib', folderId: 'p1', client: 'Acme Foods' }));
    const listed = await reg.runCall(ctx({ conversationId: 'sib' }), call('list_sources', {}), { confirmed: false });
    expect(listed.ok && listed.says).toContain('“Project”');
    expect(listed.ok && listed.says).not.toContain('“Elsewhere”');
    const ok = await reg.runCall(ctx({ conversationId: 'sib' }), call('query_data', { source: lib?.id, title: 't', measures: [{ op: 'count' }] }), { confirmed: false });
    expect(ok.ok && ok.says).toMatch(/was read on another device|no row matches|t \[result/);
    const no = await reg.runCall(ctx({ conversationId: 'sib' }), call('query_data', { source: other?.id, title: 't', measures: [{ op: 'count' }] }), { confirmed: false });
    expect(no.ok).toBe(false);
    if (!no.ok) expect(no.why).toMatch(/not in this chat or this project/);
  });

  it('a chat not in a project does not see a project library', async () => {
    const { data, db, reg, ctx } = await seed();
    const { newConversation } = await import('../../colleague/conversation');
    const { newLunaFolder } = await import('../../colleague/lunaFolder');
    await db.putStudy(newLunaFolder({ id: 'p1', at: 1, name: 'Line 7', client: 'Acme Foods' }));
    await db.putStudy(newConversation({ id: 'in-p', at: 2, name: 'In', folderId: 'p1', client: 'Acme Foods' }));
    await data.registerFile(ctx({ conversationId: 'in-p' }), { fileId: 'wb-lib', fileName: 'project.xlsx', kind: 'workbook', bytes: 10, status: 'ready', folderId: 'p1' });
    await data.registerFile(ctx(), { fileId: 'wb-mine', fileName: 'mine.xlsx', kind: 'workbook', bytes: 10, status: 'ready' });
    const listed = await reg.runCall(ctx(), call('list_sources', {}), { confirmed: false });
    expect(listed.ok && listed.says).toContain('“Mine”');
    expect(listed.ok && listed.says).not.toContain('“Project”');
  });
});
