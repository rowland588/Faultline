/* Photo to document: the library, the chain, the sources, [unclear], and the yes before a save.
 * The model is not called. A reader, when used, is a function passed in. */
import { describe, expect, it } from 'vitest';
import { unzipSync, strFromU8 } from 'fflate';
import { PHOTO_DOC_TEMPLATES, REQUIRED_PHOTO_DOCUMENTS, templateById, validateTemplate } from '../templates';
import { photoDocIntent } from '../intent';
import { figuresAreSourced, sourcedText } from '../figures';
import { applyEditedReading, rememberPhotos, structureReading } from '../reading';
import { flowPhotoDoc, proposeReading } from '../flow';
import { photoDocx } from '../docx';
import { documentHtml, photoDocForMail } from '../layout';
import { mayKeepReading, maySaveDocument } from '../commit';
import { emptySet, type PhotoDocSet } from '../shape';
import { noteKeeps } from '../../note';
import { walkPhotoRecord } from '../../liveWalk';
import { boardPhotosOf } from '../photos';

const BOARD = [
  'Tier 1 — team leaders — daily — 10 min',
  'Tier 2 — supervisors — weekly',
  'Attendees — team leaders and the supervisor',
  'Inputs — the board and yesterday’s stops',
  'Escalation — Tier 1 raises to Tier 2',
  'KPI — safety and delivery',
  'Stand-up [unclear] minutes',
].join('\n');

function confirmed(): PhotoDocSet {
  const proposed = proposeReading(emptySet(1), BOARD, ['photo-a', 'photo-b'], 1);
  const kept = flowPhotoDoc(proposed.set, { kind: 'confirm-reading' }, 2);
  return kept.set;
}

describe('the document library', () => {
  it('lists every seeded document and each template is valid', () => {
    expect(PHOTO_DOC_TEMPLATES.map(t => t.title).sort()).toEqual([...REQUIRED_PHOTO_DOCUMENTS].sort());
    expect(new Set(PHOTO_DOC_TEMPLATES.map(t => t.id)).size).toBe(PHOTO_DOC_TEMPLATES.length);
    for (const t of PHOTO_DOC_TEMPLATES) expect(validateTemplate(t), t.id).toEqual([]);
  });

  it('a new template is one file the registry imports', () => {
    expect(templateById('tier-meeting')?.sections.map(s => s.id)).toEqual(['tiers', 'attendees', 'frequency', 'time', 'duration', 'inputs', 'escalation', 'kpis']);
    expect(templateById('sipoc')?.sections[0].columns).toEqual(['Suppliers', 'Inputs', 'Process', 'Outputs', 'Customers']);
  });
});

describe('what he says', () => {
  it('hears the board phrases and leaves an ordinary file alone', () => {
    expect(photoDocIntent('Luna, read this board')?.kind).toBe('read');
    expect(photoDocIntent('make the document', { hasReading: true })?.kind).toBe('make');
    expect(photoDocIntent('make the document')).toBeUndefined();
    expect(photoDocIntent('Make a leadership presentation from that chart. Propose the East handover pilot.')).toBeUndefined();
    expect(photoDocIntent('Make an agenda from this workbook', {hasReading:true})).toBeUndefined();
    expect(photoDocIntent('make an agenda from that')).toMatchObject({ kind: 'make', templateId: 'agenda' });
    expect(photoDocIntent('make an agenda', { hasReading: true })).toMatchObject({ kind: 'make', templateId: 'agenda' });
    expect(photoDocIntent('make a SIPOC for this meeting')).toMatchObject({ kind: 'make', templateId: 'sipoc' });
    expect(photoDocIntent('add the scrap log to the agenda')).toMatchObject({ kind: 'add', text: 'the scrap log', to: 'agenda' });
    expect(photoDocIntent('Add these to the other study')).toBeUndefined();
    expect(photoDocIntent('Add 181 to the agenda study', {hasReading:true})).toBeUndefined();
    expect(photoDocIntent('Add readings to the project', {hasPhotos:true})).toBeUndefined();
    expect(photoDocIntent('Add this to the document', {hasReading:true})).toMatchObject({kind:'add'});
    expect(photoDocIntent('what documents can you make?')?.kind).toBe('list');
    expect(photoDocIntent('Build me a 5S training guide for this workbench in HTML')).toBeUndefined();
    expect(photoDocIntent('Make me a training document for lockout tagout')).toBeUndefined();
    expect(photoDocIntent('Make me a blank shift handover worksheet and then save it as HTML')).toBeUndefined();
    expect(photoDocIntent('turn this file into an SOP')).toBeUndefined();
    expect(photoDocIntent('what is the OEE?')).toBeUndefined();
    expect(photoDocIntent('make me a report')).toBeUndefined();
  });

  it('a note still keeps an ordinary line, and lets a board phrase through', () => {
    const day = '2026-12-09';
    expect(noteKeeps('Sarah said the capper is slow', day)).toBe(true);
    expect(noteKeeps('Luna, read this board', day)).toBe(false);
    expect(noteKeeps('what documents can you make?', day)).toBe(false);
    expect(noteKeeps('make an agenda from that', day)).toBe(false);
  });
});

describe('the reading and the chain', () => {
  it('keeps [unclear], keeps several photos, and does not confirm until he says yes', () => {
    const proposed = proposeReading(emptySet(1), BOARD, ['photo-a', 'photo-b', 'photo-c'], 1);
    expect(proposed.set.confirmed).toBeUndefined();
    expect(proposed.set.photoIds).toEqual(['photo-a', 'photo-b', 'photo-c']);
    expect(proposed.words).toContain('[unclear]');
    expect(proposed.set.draft?.lines.some(l => l.unclear && l.text.includes('[unclear]'))).toBe(true);
    const blocked = flowPhotoDoc(proposed.set, { kind: 'make', templateId: 'agenda' }, 2);
    expect(blocked.set.documents).toHaveLength(0);
    expect(blocked.words).toMatch(/Confirm what I read/);
    expect(mayKeepReading(false).ok).toBe(false);
  });

  it('an edited line is his words, and [unclear] stays if he leaves it', () => {
    const reading = structureReading('Tier 1 daily\nStand-up [unclear] minutes');
    const next = applyEditedReading(reading, '- Tier 1 daily\n- Stand-up [unclear] minutes\n- Bring the scrap log');
    expect(next.lines.map(l => l.text)).toContain('Stand-up [unclear] minutes');
    expect(next.lines.find(l => l.text === 'Bring the scrap log')?.source).toBe('words');
    expect(next.lines.find(l => l.text === 'Tier 1 daily')?.source).toBe('photo');
  });

  it('the agenda uses the structure’s tiers, and each section says where it came from', () => {
    let set = confirmed();
    const structure = flowPhotoDoc(set, { kind: 'make', templateId: 'tier-meeting' }, 3);
    set = structure.set;
    const tiers = structure.document?.sections.find(s => s.id === 'tiers');
    expect(tiers?.items.some(i => i.startsWith('Tier 1'))).toBe(true);
    expect(tiers?.items.some(i => i.startsWith('Tier 2'))).toBe(true);
    expect(tiers?.sources.some(s => s.kind === 'photo' && s.label === 'the photo')).toBe(true);
    expect(tiers?.items.join(' ')).toMatch(/10 min/);
    const saved = { ...set, documents: set.documents.map(d => ({ ...d, status: 'saved' as const })) };
    const added = flowPhotoDoc(saved, { kind: 'add', text: 'bring the scrap log', to: 'agenda' }, 4);
    const items = added.document?.sections.find(s => s.id === 'items');
    expect(items?.items.some(i => i.includes('Tier 1'))).toBe(true);
    expect(items?.items.some(i => i.includes('Tier 2'))).toBe(true);
    expect(items?.items).toContain('bring the scrap log');
    expect(items?.sources.map(s => s.kind).sort()).toEqual(['document', 'words']);
    expect(items?.text).toMatch(/Tier meeting structure/);
    expect(items?.text).toMatch(/your words/);
    const sipoc = flowPhotoDoc(added.set, { kind: 'make', templateId: 'sipoc' }, 5);
    const table = sipoc.document?.sections.find(s => s.kind === 'table');
    expect(table?.columns).toEqual(['Suppliers', 'Inputs', 'Process', 'Outputs', 'Customers']);
    expect(table?.rows.some(r => r.join(' ').includes('Tier 1'))).toBe(true);
    expect(table?.sources.some(s => s.kind === 'document')).toBe(true);
  });

  it('a figure that was not on the board is marked unclear', () => {
    expect(sourcedText('The meeting lasts 15 minutes and starts at 09:00.', ['Tier 1 daily'])).toBe('The meeting lasts [unclear] minutes and starts at [unclear].');
    expect(figuresAreSourced('10 min', ['Tier 1 — daily — 10 min'])).toBe(true);
    expect(figuresAreSourced('15 min', ['Tier 1 — daily — 10 min'])).toBe(false);
  });

  it('an unknown document shows an outline and is not built until he says so', () => {
    const set = confirmed();
    const outline = flowPhotoDoc(set, { kind: 'make', name: 'packing handover from the board' }, 3);
    expect(outline.set.documents).toHaveLength(0);
    expect(outline.set.pending?.kind).toBe('outline');
    expect(outline.words).toMatch(/outline/);
    const built = flowPhotoDoc(outline.set, { kind: 'outline-yes' }, 4);
    expect(built.document?.status).toBe('preview');
    expect(built.document?.sections.some(s => s.heading === 'What the board says')).toBe(true);
    expect(maySaveDocument(false).ok).toBe(false);
  });

  it('the HTML is a real table with the existing content security policy and no script', async () => {
    let set = confirmed();
    set = flowPhotoDoc(set, { kind: 'make', templateId: 'tier-meeting' }, 3).set;
    const agenda = flowPhotoDoc(set, { kind: 'make', templateId: 'agenda' }, 4);
    const sipoc = flowPhotoDoc(agenda.set, { kind: 'make', templateId: 'sipoc' }, 5);
    const built = await documentHtml(sipoc.document!, '9 December 2026', 5);
    expect(built.html).toContain('<table>');
    expect(built.html).toContain('<th');
    expect(built.html).toContain("script-src 'none'");
    expect(built.html.toLowerCase()).not.toContain('<script');
    expect(built.html).toContain('data-photo-doc="1"');
    expect(built.html).toContain('Tier 1');
    const bytes = photoDocx(sipoc.document!);
    const xml = strFromU8(unzipSync(bytes)['word/document.xml']);
    expect(xml).toContain('SIPOC');
    expect(xml).toContain('<w:tbl>');
    expect(xml).toContain('Tier 1');
    expect(photoDocForMail({ ...sipoc.document!, status: 'preview' }, built.html)).toBeUndefined();
    expect(photoDocForMail({ ...sipoc.document!, status: 'saved', artifactId: 'art-1' }, built.html)?.artifactId).toBe('art-1');
  });

  it('remembers every photo on the set', () => {
    expect(rememberPhotos(['a'], ['b', 'a', 'c'])).toEqual(['a', 'b', 'c']);
  });

  it('reads a walk photograph, and the caption said with it, from the note turn', () => {
    const row = walkPhotoRecord({ id: 't1', at: 1, blobKey: 'blob-1', caption: 'the tier board' });
    expect(boardPhotosOf({ turns: [row, { kind: 'photo', struck: true, media: { blobKey: 'gone' } }] })).toEqual([{ blobKey: 'blob-1', caption: 'the tier board' }]);
  });
});
