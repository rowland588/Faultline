/* Documents in one set know each other. A section says whether it came from the photo,
 * from his words, or from an earlier document. A missing fact stays "Not on the board." */

import { uid } from '../../lib/ids';
import { figuresAreSourced, sourcedText } from './figures';
import { templateById } from './templates';
import {
  NOT_ON_BOARD, PHOTO_SOURCE, WORDS_SOURCE, documentSource,
  type BoardAddition, type BoardLine, type BoardReading, type DocSectionOut, type DocTemplate,
  type LineSource, type PhotoDocSet, type PhotoDocument, type SectionKind, type TemplateSection,
} from './shape';

export interface OutlineSection { id: string; heading: string; kind: SectionKind }

export function customOutline(name: string): OutlineSection[] {
  const title = name.trim() || 'Document';
  return [
    { id: 'purpose', heading: `Purpose of ${title}`, kind: 'prose' },
    { id: 'board', heading: 'What the board says', kind: 'list' },
    { id: 'people', heading: 'People', kind: 'list' },
    { id: 'steps', heading: 'Steps', kind: 'list' },
    { id: 'open', heading: 'Not on the board', kind: 'prose' },
  ];
}

export function customTemplate(name: string, sections: readonly OutlineSection[]): DocTemplate {
  const hints: Record<string, readonly string[]> = {
    purpose: ['purpose', 'why', 'aim'],
    board: [],
    people: ['attend', 'team', 'who', 'operator', 'supervisor', 'leader'],
    steps: ['step', 'then', 'agenda', 'will'],
    open: [],
  };
  return {
    id: `custom-${name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'document'}`,
    title: name.trim() || 'Document',
    also: [],
    summary: 'A document he asked for that is not in the library.',
    reads: ['tier-meeting', 'agenda'],
    sections: sections.map(s => ({ ...s, hints: hints[s.id] ?? [] })),
  };
}

export function latestDocument(set: PhotoDocSet, templateId: string): PhotoDocument | undefined {
  return [...set.documents].reverse().find(d => d.templateId === templateId);
}

function hit(line: string, hint: string): boolean {
  const h = hint.toLowerCase();
  if (h.length <= 3) return new RegExp(`\\b${h.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i').test(line);
  return line.toLowerCase().includes(h);
}

function belongs(line: string, section: TemplateSection): boolean {
  if (section.lead && new RegExp(`^${section.lead}`, 'i').test(line.trim())) return true;
  return section.hints.some(h => hit(line, h));
}

function sourceOf(line: BoardLine): LineSource {
  return line.source === 'words' ? WORDS_SOURCE : PHOTO_SOURCE;
}

function uniqSources(sources: readonly LineSource[]): LineSource[] {
  const out: LineSource[] = [];
  for (const s of sources) if (!out.some(x => x.kind === s.kind && x.label === s.label && x.documentId === s.documentId)) out.push(s);
  return out;
}

function sourceLine(sources: readonly LineSource[]): string {
  if (!sources.length) return 'Source · not on the board';
  return `Source · ${sources.map(s => s.label).join(' · ')}`;
}

function guard(text: string, allowed: readonly string[]): string {
  const next = sourcedText(text, allowed);
  return figuresAreSourced(next, allowed) ? next : sourcedText(next, allowed);
}

function linesOf(reading: BoardReading | undefined, additions: readonly BoardAddition[], about?: string): BoardLine[] {
  const fromReading = reading?.lines ?? [];
  const extra = additions
    .filter(a => !about || !a.about || a.about.toLowerCase() === about.toLowerCase())
    .map(a => ({ text: a.text, unclear: /\[unclear\]/i.test(a.text), source: 'words' as const }));
  return [...fromReading, ...extra];
}

function sectionOut(section: TemplateSection, items: BoardLine[], allowed: readonly string[]): DocSectionOut {
  const sources = uniqSources(items.map(sourceOf));
  const cleaned = items.map(i => guard(i.text, allowed)).filter(t => t && t !== '[unclear]');
  if (section.kind === 'list') {
    return { id: section.id, heading: section.heading, kind: 'list', text: cleaned.length ? sourceLine(sources) : NOT_ON_BOARD, items: cleaned, columns: [], rows: [], sources };
  }
  const text = cleaned.length ? `${cleaned.join(' ')} ${sourceLine(sources)}` : NOT_ON_BOARD;
  return { id: section.id, heading: section.heading, kind: 'prose', text: guard(text, allowed), items: [], columns: [], rows: [], sources };
}

function tableOut(section: TemplateSection, rows: string[][], sources: LineSource[], allowed: readonly string[]): DocSectionOut {
  const columns = [...(section.columns ?? [])];
  const clean = rows.map(row => columns.map((_, i) => guard(row[i]?.trim() || 'Not on the board', allowed)));
  return {
    id: section.id, heading: section.heading, kind: 'table', text: sourceLine(sources), items: [], columns, rows: clean, sources: uniqSources(sources),
  };
}

function docItems(doc: PhotoDocument | undefined, sectionId: string): string[] {
  return doc?.sections.find(s => s.id === sectionId)?.items ?? [];
}

function focusTier(focus: string | undefined): string | undefined {
  return /tier\s*\d+/i.exec(focus ?? '')?.[0]?.toLowerCase().replace(/\s+/g, ' ');
}

function fillAgenda(template: DocTemplate, set: PhotoDocSet, focus: string | undefined, allowed: string[]): DocSectionOut[] {
  const structure = latestDocument(set, 'tier-meeting');
  const tiers = docItems(structure, 'tiers');
  const want = focusTier(focus);
  const chosen = want ? tiers.filter(t => t.toLowerCase().includes(want)) : tiers;
  const used = chosen.length ? chosen : tiers;
  const additions = set.additions.filter(a => !a.about || /agenda/i.test(a.about)).map(a => a.text);
  const items = [...used, ...additions];
  const sources: LineSource[] = [];
  if (structure && used.length) sources.push(documentSource(structure.title, structure.id));
  if (additions.length) sources.push(WORDS_SOURCE);
  const meeting = want ? `${want.replace(/\b\w/g, c => c.toUpperCase())} meeting` : (structure?.title ?? 'The meeting');
  return template.sections.map(section => {
    if (section.id === 'items') {
      const lines = items.map(text => ({ text, unclear: /\[unclear\]/i.test(text), source: 'photo' as const }));
      const out = sectionOut({ ...section, kind: 'list' }, lines, allowed);
      return { ...out, sources: items.length ? sources : [], text: items.length ? sourceLine(sources) : NOT_ON_BOARD };
    }
    if (section.id === 'meeting') {
      const text = `${meeting}. ${structure ? sourceLine([documentSource(structure.title, structure.id)]) : 'Source · the photo'}`;
      return { id: section.id, heading: section.heading, kind: 'prose', text: guard(text, allowed), items: [], columns: [], rows: [], sources: structure ? [documentSource(structure.title, structure.id)] : [PHOTO_SOURCE] };
    }
    const pool = linesOf(set.confirmed, set.additions, 'agenda').filter(l => belongs(l.text, section));
    return sectionOut(section, pool, allowed);
  });
}

function cell(values: readonly string[]): string {
  const kept = values.map(v => v.trim()).filter(v => v && v !== NOT_ON_BOARD);
  return kept.length ? kept.join('; ') : 'Not on the board';
}

function fillSipoc(template: DocTemplate, set: PhotoDocSet, allowed: string[]): DocSectionOut[] {
  const agenda = latestDocument(set, 'agenda');
  const structure = latestDocument(set, 'tier-meeting');
  const steps = docItems(agenda, 'items');
  const suppliers = docItems(structure, 'attendees');
  const inputs = [...docItems(structure, 'inputs'), ...docItems(agenda, 'inputs')];
  const outputs = linesOf(set.confirmed, set.additions).filter(l => /\b(?:output|produc|decision|agree)\b/i.test(l.text)).map(l => l.text);
  const customers = docItems(structure, 'escalation');
  const sources: LineSource[] = [];
  if (structure) sources.push(documentSource(structure.title, structure.id));
  if (agenda) sources.push(documentSource(agenda.title, agenda.id));
  if (!sources.length) sources.push(PHOTO_SOURCE);
  const process = steps.length ? steps : ['Not on the board'];
  const rows = process.map(step => [cell(suppliers), cell(inputs), step, cell(outputs), cell(customers)]);
  const section = template.sections[0];
  return [tableOut(section, rows, sources, allowed)];
}

function fillRaci(template: DocTemplate, set: PhotoDocSet, allowed: string[]): DocSectionOut[] {
  const agenda = latestDocument(set, 'agenda');
  const tasks = docItems(agenda, 'items');
  const named = linesOf(set.confirmed, set.additions).filter(l => /\b(?:responsible|accountable|consulted|informed)\b/i.test(l.text));
  const sources: LineSource[] = [];
  if (agenda) sources.push(documentSource(agenda.title, agenda.id));
  if (named.length) sources.push(...named.map(sourceOf));
  if (!sources.length) sources.push(PHOTO_SOURCE);
  const rows = (tasks.length ? tasks : ['Not on the board']).map(task => {
    const line = named.find(l => l.text.toLowerCase().includes(task.toLowerCase().slice(0, 12)))?.text ?? '';
    const pick = (word: string) => new RegExp(word, 'i').test(line) ? line : 'Not on the board';
    return [task, pick('responsible'), pick('accountable'), pick('consulted'), pick('informed')];
  });
  return [tableOut(template.sections[0], rows, sources, allowed)];
}

function fillFmea(template: DocTemplate, set: PhotoDocSet, allowed: string[]): DocSectionOut[] {
  const lines = linesOf(set.confirmed, set.additions).filter(l => belongs(l.text, template.sections[0]));
  const sources = lines.length ? lines.map(sourceOf) : [PHOTO_SOURCE];
  const rows = lines.length
    ? lines.map(l => [l.text, l.text, 'Not on the board', 'Not on the board', 'Not on the board'])
    : [['Not on the board', 'Not on the board', 'Not on the board', 'Not on the board', 'Not on the board']];
  return [tableOut(template.sections[0], rows, sources, allowed)];
}

function fillActions(template: DocTemplate, set: PhotoDocSet, allowed: string[]): DocSectionOut[] {
  const minutes = latestDocument(set, 'minutes');
  const agenda = latestDocument(set, 'agenda');
  const agreed = [...docItems(minutes, 'agreed'), ...set.additions.filter(a => /action/i.test(a.about ?? '') || /\b(?:will|action)\b/i.test(a.text)).map(a => a.text)];
  const sources: LineSource[] = [];
  if (minutes) sources.push(documentSource(minutes.title, minutes.id));
  if (agenda && !agreed.length) sources.push(documentSource(agenda.title, agenda.id));
  if (set.additions.length) sources.push(WORDS_SOURCE);
  if (!sources.length) sources.push(PHOTO_SOURCE);
  const tasks = agreed.length ? agreed : docItems(agenda, 'items');
  const rows = (tasks.length ? tasks : ['Not on the board']).map(task => [task, 'Not on the board', 'Not on the board', sources.map(s => s.label).join(', ') || 'the photo']);
  return [tableOut(template.sections[0], rows, sources, allowed)];
}

function fillGeneric(template: DocTemplate, set: PhotoDocSet, allowed: string[]): DocSectionOut[] {
  const pool = linesOf(set.confirmed, set.additions);
  const used = new Set<string>();
  const sections = template.sections.filter(s => s.kind !== 'table').map(section => {
    if (section.id === 'board') {
      const items = pool.filter(l => !used.has(l.text));
      return sectionOut(section, items, allowed);
    }
    const items = pool.filter(l => belongs(l.text, section));
    for (const item of items) used.add(item.text);
    return sectionOut(section, items, allowed);
  });
  const dropped = pool.filter(l => !sections.some(s => s.items.includes(l.text) || s.text.includes(l.text)));
  if (dropped.length && !template.sections.some(s => s.id === 'board')) {
    const lines = dropped.filter(l => !sections.some(s => s.items.includes(guard(l.text, allowed))));
    if (lines.length) sections.push(sectionOut({ id: 'also', heading: 'Also on the board', kind: 'list', hints: [] }, lines, allowed));
  }
  return sections;
}

export function allowedText(set: PhotoDocSet): string[] {
  const out: string[] = [];
  for (const line of set.confirmed?.lines ?? []) out.push(line.text);
  for (const line of set.draft?.lines ?? []) out.push(line.text);
  for (const add of set.additions) out.push(add.text);
  for (const doc of set.documents) {
    out.push(doc.title);
    for (const s of doc.sections) {
      out.push(s.heading, s.text, ...s.items, ...s.rows.flat());
    }
  }
  return out;
}

export function fillDocument(template: DocTemplate, set: PhotoDocSet, focus?: string, at = Date.now()): PhotoDocument {
  const allowed = allowedText(set);
  let sections: DocSectionOut[];
  if (template.id === 'agenda') sections = fillAgenda(template, set, focus, allowed);
  else if (template.id === 'sipoc') sections = fillSipoc(template, set, allowed);
  else if (template.id === 'raci') sections = fillRaci(template, set, allowed);
  else if (template.id === 'fmea') sections = fillFmea(template, set, allowed);
  else if (template.id === 'action-log') sections = fillActions(template, set, allowed);
  else sections = fillGeneric(template, set, allowed);
  const want = template.id === 'agenda' ? focusTier(focus) : undefined;
  const title = want ? `${want.replace(/\b\w/g, c => c.toUpperCase())} meeting agenda` : template.title;
  return { id: uid(), templateId: template.id, title, status: 'preview', sections, at };
}

export function templateFor(id: string | undefined, name: string | undefined, outline?: readonly OutlineSection[]): DocTemplate | undefined {
  if (id) return templateById(id);
  if (name && outline) return customTemplate(name, outline);
  if (name) return customTemplate(name, customOutline(name));
  return undefined;
}

export function bestTemplateId(reading: BoardReading): string | undefined {
  let best = '';
  let score = 0;
  for (const t of ['tier-meeting', 'a3', 'fishbone', 'five-whys', 'standard-work', 'gemba', 'kaizen', 'kpi-board'] as const) {
    const template = templateById(t);
    if (!template) continue;
    const n = reading.lines.filter(l => template.sections.some(s => belongs(l.text, s))).length;
    if (n > score) { score = n; best = t; }
  }
  return score > 0 ? best : undefined;
}
