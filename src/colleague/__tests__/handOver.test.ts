/* THE REPORT HANDED OVER, WITH ITS PHOTOS (10 December): the words, the file, the pictures, the size, the email — in code, no model asked.
 * The pictures and the delivery are the two doors a test replaces; everything between is the app's own. */
import 'fake-indexeddb/auto';
import { unzipSync, strFromU8 } from 'fflate';
import { beforeEach, describe, expect, it } from 'vitest';
import { getStudy, patchStudy, putStudy } from '../../db';
import { appendTurn, newConversation } from '../conversation';
import { outputsOfConversation } from '../../capabilities/data';
import { handOverIntent } from '../handIntent';
import { handLab, handOverTurn, type HandOverDeps } from '../handOver';
import { walkReportTurn, isControl } from '../walkReport';
import { standingArtifacts } from '../htmlArtifacts';
import { thisOf } from '../../lib/mail/draft';
import { PHOTO_STEPS, fitEdge, photoLab, photosOf, reportPhotoImages, type PhotoDeps, type PhotoImage } from '../../lib/data/reportPhotos';
import { reportDocx } from '../../lib/data/reportDocx';
import { reportHtmlDocument } from '../../lib/data/reportHtml';
import { reportPdf } from '../../lib/data/reportFiles';
import type { ToolStudy } from '../../lib/study';

/* a real 1x1 JPEG */
const JPEG = 'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQEASABIAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////wgALCAABAAEBAREA/8QAFBABAAAAAAAAAAAAAAAAAAAAAP/aAAgBAQABPxA=';
const img = (bytes = 40_000, width = 800, height = 600): PhotoImage => ({ dataUrl: JPEG, width, height, bytes });
const now = new Date(2026, 11, 10, 9, 0).getTime();
const said = (cid: string, at: number, text: string) => appendTurn(patchStudy, cid, { id: 'u' + at + Math.random(), at, who: 'Rowland', kind: 'said', heard: text, text });

/** the pictures a walk took: found by key, shrunk by a fake canvas that gives smaller files at smaller edges */
function fakePhotos(have: string[], seen: { edge: number; quality: number }[] = []): PhotoDeps {
  return {
    load: async key => (have.includes(key) ? new Blob([key], { type: 'image/jpeg' }) : undefined),
    shrink: async (_b, edge, quality) => { seen.push({ edge, quality }); return img(Math.round(edge * 300), edge, Math.round(edge * 0.75)); },
  };
}
const delivered: { name: string; type: string; keep: boolean; size: number }[] = [];
const fakeHand: HandOverDeps = {
  images: report => reportPhotoImages(report, 3_000_000),
  pdf: async () => new Blob(['%PDF-fake'], { type: 'application/pdf' }),
  docx: (report, images, printed) => new Blob([reportDocx(report, images, printed) as BlobPart], { type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' }),
  deliver: async (blob, name, keep) => { delivered.push({ name, type: blob.type, keep, size: blob.size }); return 'downloaded'; },
};

async function walkWithReport(id: string) {
  await putStudy(newConversation({ id, at: now - 3_600_000, name: 'Walk', note: true }));
  await patchStudy(id, cur => ({ facts: { ...cur.facts, position: { said: 'U3 Divider', area: 'U3 Divider', at: now, how: 'said' } } as ToolStudy['facts'] }));
  await said(id, now - 3_000_000, 'Divider guard is loose on the infeed side');
  await appendTurn(patchStudy, id, { id: 'p1', at: now - 2_900_000, kind: 'photo', text: 'Divider HMI screen', media: { blobKey: 'pic-1', mime: 'image/jpeg', capturedAt: now - 2_900_000 } } as never);
  await appendTurn(patchStudy, id, { id: 'r1', at: now - 2_890_000, who: 'Luna', kind: 'reply', text: 'The screen shows Speed 42 per minute and alarm 17.' });
  await appendTurn(patchStudy, id, { id: 'p2', at: now - 2_800_000, kind: 'photo', text: 'Reject gate', media: { blobKey: 'pic-2', mime: 'image/jpeg', capturedAt: now - 2_800_000 } } as never);
  await appendTurn(patchStudy, id, { id: 'p3', at: now - 2_700_000, kind: 'photo', text: 'Old label', media: { blobKey: 'pic-gone', mime: 'image/jpeg', capturedAt: now - 2_700_000 } } as never);
  await said(id, now - 2_600_000, 'We need to replace the air regulator by Friday');
  await walkReportTurn(id, 'build this note into a report, it will be a report we are sending out', now - 2_500_000);
  await walkReportTurn(id, 'yes', now - 2_400_000);
}

beforeEach(() => { delivered.length = 0; photoLab.deps = fakePhotos(['pic-1', 'pic-2']); handLab.deps = fakeHand; });

describe('the words that hand a report over', () => {
  it('reads hand it over, give me the PDF, export as Word — and nothing else', () => {
    for (const w of ['hand it over', 'Hand over', 'Luna, can you hand the report over please', 'hand over the report', 'give me the PDF', 'give me a Word file', 'give me the report as a PDF', 'export as PDF', 'export the report as a PDF', 'export as Word', 'make the PDF', 'download it as a Word document', 'PDF please']) {
      expect(handOverIntent(w), w).not.toBeNull();
    }
    expect(handOverIntent('give me the Word file')?.format).toBe('docx');
    expect(handOverIntent('export as Word')?.format).toBe('docx');
    expect(handOverIntent('hand it over')?.format).toBe('pdf');
    expect(handOverIntent('give me the pdf')?.format).toBe('pdf');
    for (const w of ['send the report to Jane', 'what is a PDF', 'hand me the spanner', 'the Word of the day', 'make a report', 'build this note into a report', 'I will hand it over to Jane tomorrow if she is in', 'show me the downtime as a chart']) {
      expect(handOverIntent(w), w).toBeNull();
    }
    expect(isControl('hand it over')).toBe(true);
  });
});

describe('a walk report with its photos', () => {
  it('draws each photo as a picture with its caption and what was read from it, in the saved report', async () => {
    await walkWithReport('walk-a');
    const study = (await getStudy('walk-a'))!;
    const report = outputsOfConversation(study).reports[0];
    const photos = report.sections.find(s => s.heading === 'Photos')!.photos!;
    expect(photos.map(p => p.blobKey)).toEqual(['pic-1', 'pic-2', 'pic-gone']);
    expect(photos[0]).toMatchObject({ caption: 'Divider HMI screen', read: 'The screen shows Speed 42 per minute and alarm 17.' });
    const html = (await standingArtifacts()).find(a => a.reportId === report.id)!.html;
    expect(html.match(/<img src="data:image\/jpeg;base64,/g)).toHaveLength(2);
    expect(html).toMatch(/Photo 1 · \d\d:\d\d<\/b> — Divider HMI screen/);
    expect(html).toMatch(/Read from it: The screen shows Speed 42/);
    /* the one that is not on this device is said so, never replaced */
    expect(html).toMatch(/The picture is not on this device/);
    expect(html).toMatch(/img-src data:/);
  });

  it('keeps the set under the budget by stepping every picture down together, and drops one that is not there', async () => {
    const seen: { edge: number; quality: number }[] = [];
    const report = { sections: [{ id: 's', kind: 'text' as const, heading: 'Photos', photos: ['a', 'b', 'c', 'x'].map((k, i) => ({ blobKey: k, at: i, caption: k })) }] };
    const deps = fakePhotos(['a', 'b', 'c'], seen);
    const big = await reportPhotoImages(report, 10_000_000, deps);
    expect([...big.keys()]).toEqual(['a', 'b', 'c']);
    expect(big.get('a')!.width).toBe(PHOTO_STEPS[0].edge);
    /* 3 pictures at 300 bytes per pixel of edge: 1000 → 900 000; a 500 000 budget needs the 640 step (576 000 is still over) → 480 */
    const small = await reportPhotoImages(report, 500_000, deps);
    const widths = new Set([...small.values()].map(v => v.width));
    expect(widths.size).toBe(1);
    expect([...small.values()].reduce((n, v) => n + v.bytes, 0)).toBeLessThanOrEqual(500_000);
    expect(small.get('a')!.width).toBeLessThan(PHOTO_STEPS[0].edge);
    expect(small.has('x')).toBe(false);
  });

  it('never makes a picture larger, and fits the long edge', () => {
    expect(fitEdge(4000, 3000, 1000)).toEqual({ width: 1000, height: 750 });
    expect(fitEdge(600, 400, 1000)).toEqual({ width: 600, height: 400 });
  });

  it('is in the Word file as real pictures, and in the PDF', async () => {
    await walkWithReport('walk-b');
    const report = outputsOfConversation((await getStudy('walk-b'))!).reports[0];
    const images = new Map([['pic-1', img()], ['pic-2', img(30_000, 600, 800)]]);
    const files = unzipSync(reportDocx(report, images, '10/12/2026'));
    expect(Object.keys(files).filter(f => f.startsWith('word/media/'))).toEqual(['word/media/photo1.jpg', 'word/media/photo2.jpg']);
    const doc = strFromU8(files['word/document.xml']);
    expect(doc.match(/<w:drawing>/g)).toHaveLength(2);
    expect(doc).toMatch(/Photo 1 · \d\d:\d\d — Divider HMI screen/);
    expect(doc).toMatch(/Read from it: The screen shows Speed 42/);
    expect(doc).toMatch(/The picture is not on this device/);
    expect(strFromU8(files['word/_rels/document.xml.rels'])).toMatch(/media\/photo2\.jpg/);
    expect(strFromU8(files['[Content_Types].xml'])).toMatch(/Extension="jpg"/);
    /* the PDF: drawn with the same pictures, a real PDF file */
    const pdf = await reportPdf({ report, results: new Map(), charts: new Map(), printed: '10/12/2026', images });
    const head = new Uint8Array(await pdf.arrayBuffer()).slice(0, 5);
    expect(String.fromCharCode(...head)).toBe('%PDF-');
    expect(pdf.size).toBeGreaterThan(2000);
  }, 30000);

  it('goes by email as the same HTML with its pictures, under the attachment cap', async () => {
    await walkWithReport('walk-c');
    const outputs = outputsOfConversation((await getStudy('walk-c'))!);
    const report = outputs.reports[0];
    const images = await reportPhotoImages(report, 850_000);
    const mail = thisOf(outputs, { reportId: report.id, images });
    if ('why' in mail) throw new Error(mail.why);
    const html = (mail.files ?? []).find(f => f.name.endsWith('.html'))!;
    const text = atob(html.bytes);
    expect(text).toMatch(/data:image\/jpeg;base64,/);
    expect(html.bytes.length).toBeLessThan(2_000_000);
    expect(reportHtmlDocument({ report, results: new Map(), charts: new Map(), printed: 'x', images }).length).toBeGreaterThan(text.length * 0.5);
  });
});

describe('handing the report over', () => {
  it('finishes a report still building, makes the PDF with its photos, and says so', async () => {
    await walkWithReport('walk-d');
    expect((await getStudy('walk-d'))!.facts).toMatchObject({ walkReport: { status: 'building' } });
    const turn = await handOverTurn('walk-d', 'hand it over', now);
    expect(turn?.words).toMatch(/The report is finished\. Your walk report “Walk report — U3 Divider/);
    expect(turn?.words).toMatch(/made as a PDF with 2 photos/);
    expect(turn?.words).toMatch(/1 of the 3 photos was not on this device/);
    expect(turn?.words).toMatch(/Tap Open to read it first, then Send/);
    expect(delivered).toHaveLength(1);
    expect(delivered[0]).toMatchObject({ type: 'application/pdf', keep: true });
    expect(delivered[0].name).toMatch(/^Walk report — U3 Divider.*\.pdf$/);
    expect((await getStudy('walk-d'))!.facts).toMatchObject({ walkReport: { status: 'done' } });
  });

  it('makes the Word file when Word is asked for, and keeps no PDF copy of it', async () => {
    await walkWithReport('walk-e');
    const turn = await handOverTurn('walk-e', 'give me the Word file', now);
    expect(turn?.words).toMatch(/made as a Word file/);
    expect(delivered[0].name).toMatch(/\.docx$/);
    expect(delivered[0].keep).toBe(false);
  });

  it('says plainly when a walk has no report yet, and leaves a plain chat with none to Luna', async () => {
    await putStudy(newConversation({ id: 'walk-f', at: now, name: 'Walk', note: true }));
    expect((await handOverTurn('walk-f', 'hand it over', now))?.words).toMatch(/no report to hand over/);
    await putStudy(newConversation({ id: 'chat-g', at: now, name: 'Chat' }));
    expect(await handOverTurn('chat-g', 'give me the PDF', now)).toBeUndefined();
    expect(delivered).toHaveLength(0);
  });

  it('names the failure and keeps the report when the file cannot be made', async () => {
    await walkWithReport('walk-h');
    handLab.deps = { ...fakeHand, pdf: async () => { throw new Error('the PDF library did not load'); } };
    const turn = await handOverTurn('walk-h', 'export as PDF', now);
    expect(turn?.words).toMatch(/I could not make the PDF: the PDF library did not load/);
    expect(turn?.words).toMatch(/still in Artifacts/);
  });

  it('counts the photos the report holds', async () => {
    await walkWithReport('walk-i');
    expect(photosOf(outputsOfConversation((await getStudy('walk-i'))!).reports[0])).toHaveLength(3);
  });
});
