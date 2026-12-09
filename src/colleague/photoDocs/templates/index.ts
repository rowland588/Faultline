/* One file, one document. Add a template by adding a file here and a line below. */
import actionLog from './actionLog';
import a3 from './a3';
import agenda from './agenda';
import charter from './charter';
import communication from './communication';
import fishbone from './fishbone';
import fiveWhys from './fiveWhys';
import fmea from './fmea';
import gemba from './gemba';
import kaizen from './kaizen';
import kpiBoard from './kpiBoard';
import leaderStandard from './leaderStandard';
import minutes from './minutes';
import processMap from './processMap';
import raci from './raci';
import sipoc from './sipoc';
import standardWork from './standardWork';
import terms from './terms';
import tierMeeting from './tierMeeting';
import training from './training';
import type { DocTemplate, TemplateSection } from '../shape';

export const PHOTO_DOC_TEMPLATES: readonly DocTemplate[] = [
  tierMeeting, agenda, terms, sipoc, raci, a3, standardWork, processMap, fishbone, fiveWhys,
  actionLog, kaizen, charter, fmea, leaderStandard, kpiBoard, gemba, training, communication, minutes,
];

export const REQUIRED_PHOTO_DOCUMENTS = [
  'Tier meeting structure',
  'Meeting agenda',
  'Terms of reference',
  'SIPOC',
  'RACI',
  'A3',
  'Standard work / SOP',
  'Process map / swim lane outline',
  'Fishbone (Ishikawa)',
  '5 Whys',
  'Action log',
  'Kaizen event charter',
  'Project charter (DMAIC/PDCA)',
  'FMEA outline',
  'Leader standard work',
  'KPI/visual management board spec',
  'Gemba / line walk report',
  'Training plan',
  'Communication plan',
  'Minutes',
] as const;

const KINDS = new Set(['prose', 'list', 'table']);

/** What is wrong with a template. An empty list is a template the registry will offer. */
export function validateTemplate(t: DocTemplate): string[] {
  const why: string[] = [];
  if (!t.id || !/^[a-z0-9-]+$/.test(t.id)) why.push('id');
  if (!t.title.trim()) why.push('title');
  if (!t.summary.trim()) why.push('summary');
  if (!t.sections.length) why.push('sections');
  const ids = new Set<string>();
  for (const s of t.sections) why.push(...sectionWhy(s, ids));
  return why;
}

function sectionWhy(s: TemplateSection, ids: Set<string>): string[] {
  const why: string[] = [];
  if (!s.id || ids.has(s.id)) why.push(`section ${s.id || '(blank)'}`);
  ids.add(s.id);
  if (!s.heading.trim()) why.push(`${s.id} heading`);
  if (!KINDS.has(s.kind)) why.push(`${s.id} kind`);
  if (s.kind === 'table' && (s.columns?.length ?? 0) < 2) why.push(`${s.id} columns`);
  if (s.kind !== 'table' && s.columns?.length) why.push(`${s.id} columns`);
  return why;
}

export function templateById(id: string): DocTemplate | undefined {
  return PHOTO_DOC_TEMPLATES.find(t => t.id === id);
}

/** The template whose title or other name is the longest one inside the words. */
export function templateByWords(words: string): DocTemplate | undefined {
  const s = words.toLowerCase();
  let best: DocTemplate | undefined;
  let score = 0;
  for (const t of PHOTO_DOC_TEMPLATES) {
    for (const name of [t.title, ...t.also]) {
      const n = name.toLowerCase();
      if (n.length > score && s.includes(n)) { best = t; score = n.length; }
    }
  }
  return best;
}
