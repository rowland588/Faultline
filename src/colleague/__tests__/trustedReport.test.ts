/* THE TRUSTED INVESTIGATION REPORT, HANDED OVER (10 December). A walk's "hand it over" goes through the engine: filed into findings,
 * drawn as fixed A4 pages, checked — the checks said with it and held for the bar — and made as a PDF or Word file. A house rule said
 * on the walk is kept and used. No model is asked; the PDF door is a test's. Example figures. */
import 'fake-indexeddb/auto';
import { unzipSync, strFromU8 } from 'fflate';
import { beforeEach, describe, expect, it } from 'vitest';
import { getStudy, patchStudy, putStudy } from '../../db';
import { appendTurn, newConversation } from '../conversation';
import { handLab, handOverTurn, type HandOverDeps } from '../handOver';
import { isControl, walkReportAsk, walkReportTurn } from '../walkReport';
import { walkInvestigation, walkLinesOf } from '../walkInvestigation';
import { handChecksFor } from '../../lib/handChecks';
import { loadHouseRules } from '../../lib/investigation/houseRuleStore';
import { reportDocx } from '../../lib/data/reportDocx';
import type { PhotoImage } from '../../lib/data/reportPhotos';
import type { ToolStudy } from '../../lib/study';

const JPEG = 'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQEASABIAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////wgALCAABAAEBAREA/8QAFBABAAAAAAAAAAAAAAAAAAAAAP/aAAgBAQABPxA=';
const now = new Date(2026, 11, 10, 12, 0).getTime();
const said = (cid: string, at: number, text: string) => appendTurn(patchStudy, cid, { id: 'u' + at + Math.random(), at, who: 'Rowland', kind: 'said', heard: text, text });
const drawn: string[] = [];
const delivered: { name: string; type: string; blob: Blob }[] = [];
const deps: HandOverDeps = {
  images: async () => new Map<string, PhotoImage>([['pic-1', { dataUrl: JPEG, width: 800, height: 600, bytes: 300 }]]),
  pdf: async () => { throw new Error('the old PDF path is not used for a walk'); },
  docx: (report, images, printed) => new Blob([reportDocx(report, images, printed) as BlobPart], { type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' }),
  deliver: async (blob, name) => { delivered.push({ name, type: blob.type, blob }); return 'downloaded'; },
  investigation: {
    pdf: async html => { drawn.push(html); return { blob: new Blob(['%PDF-fake'], { type: 'application/pdf' }), overflow: [] }; },
    rules: () => loadHouseRules(),
  },
};

async function walk(id: string) {
  await putStudy(newConversation({ id, at: now - 3_600_000, name: 'Walk', note: true }));
  await patchStudy(id, cur => ({ facts: { ...cur.facts, position: { said: 'U3', area: 'U3', at: now, how: 'said' } } as ToolStudy['facts'] }));
  await said(id, now - 3_000_000, 'At the divider on line A underweights stop the line 50 times a shift');
  await appendTurn(patchStudy, id, { id: 'p1', at: now - 2_900_000, kind: 'photo', text: 'Divider checkweigher screen', media: { blobKey: 'pic-1', mime: 'image/jpeg', capturedAt: now - 2_900_000 } } as never);
  await appendTurn(patchStudy, id, { id: 'r1', at: now - 2_890_000, who: 'Luna', kind: 'reply', text: 'The screen shows target 890 g and mean 892.1 g.' });
  await said(id, now - 2_800_000, 'Packing: we need to re-centre the checkweigher by Friday');
  await walkReportTurn(id, 'build this into a report, we are sending it out', now - 2_500_000);
  await walkReportTurn(id, 'yes', now - 2_400_000);
}

beforeEach(() => { drawn.length = 0; delivered.length = 0; handLab.deps = deps; });

describe('a walk handed over as a trusted investigation report', () => {
  it('“build this into a report” starts one; the walk is filed into findings by code', async () => {
    expect(walkReportAsk('build this into a report, we are sending it out')).toEqual({ audience: 'out' });
    expect(walkReportAsk('Luna, make an investigation report from this walk')).toEqual({});
    await walk('tw-1');
    const study = (await getStudy('tw-1'))!;
    const lines = walkLinesOf(study);
    expect(lines.map(l => l.kind)).toEqual(['said', 'photo', 'said']);
    expect(lines[1]).toMatchObject({ blobKey: 'pic-1', read: 'The screen shows target 890 g and mean 892.1 g.' });
    const inv = walkInvestigation(study, { reportId: 'r', audience: 'out' });
    expect(inv.area).toBe('U3');
    expect(inv.stages.map(s => s.id)).toEqual(['divider', 'packing']);
    expect(inv.findings[0]).toMatchObject({ line: 'A', photos: ['p1'], severity: 'high' });
    expect(inv.measurements.filter(m => m.source === 'measured').map(m => m.value)).toEqual([890, 892.1]);
  });

  it('“hand it over” makes the PDF from the engine’s pages and says the checks', async () => {
    await walk('tw-2');
    const r = await handOverTurn('tw-2', 'hand it over', now);
    expect(drawn).toHaveLength(1);
    expect(drawn[0]).toMatch(/data-kind="attack"/);
    expect(drawn[0]).toMatch(/<img src="data:image\/jpeg;base64,/);
    expect(delivered[0]).toMatchObject({ type: 'application/pdf' });
    expect(r?.words).toMatch(/laid out and checked by the app/);
    expect(r?.words).toMatch(/Check before sending: .*to look at/);
    expect(r?.words).toMatch(/no owner or date/);
    const checks = handChecksFor(delivered[0].name);
    expect(checks?.some(c => /no owner or date/.test(c.text))).toBe(true);
  });

  it('“give me the Word file” pours the same report into Word', async () => {
    await walk('tw-3');
    const r = await handOverTurn('tw-3', 'give me the Word file', now);
    expect(delivered[0].name).toMatch(/\.docx$/);
    const doc = strFromU8(unzipSync(new Uint8Array(await delivered[0].blob.arrayBuffer()))['word/document.xml']);
    expect(doc).toMatch(/Executive summary/);
    expect(doc).toMatch(/Where we attack/);
    expect(doc).toMatch(/owner: to assign/);
    expect(doc).toMatch(/r:embed=/);
    expect(r?.words).toMatch(/Word file/);
  });

  it('keeps a house rule said on the walk, never as a line of the report, and uses it', async () => {
    await walk('tw-4');
    expect(isControl('lead with money')).toBe(true);
    const r = await walkReportTurn('tw-4', 'lead with money', now);
    expect(r?.words).toMatch(/Noted as a house rule for your reports: Lead with the money/);
    expect((await loadHouseRules()).map(x => x.id)).toContain('money-first');
    await handOverTurn('tw-4', 'hand it over', now);
    const summary = drawn[0].split('data-kind="summary"')[1];
    expect(summary.indexOf('The impact')).toBeLessThan(summary.indexOf('The problem'));
    expect(walkLinesOf((await getStudy('tw-4'))!).some(l => /lead with money/.test(l.text))).toBe(false);
  });
});
