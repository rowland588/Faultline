/* A film from an ask. A named lesson uses that lesson. OEE uses the loss engine.
 * "Of this" uses the chart already in the conversation. Nothing else is swapped in. */
import { uid } from '../lib/ids';
import { getStudy } from '../db';
import { outputsOfConversation } from '../capabilities/data';
import { chartNow, seriesOf, type ConvReport } from '../lib/data/outputs';
import { runLossEngine } from '../lib/lossEngine/runLossEngine';
import type { LossEngineReport } from '../lib/lossEngine/types';
import { methodRecords } from '../catalogue/methodIndex';
import { libraryDocument, writingRequest } from './knowledgeDocuments';
import { findLibraryFilm, libraryCard } from './filmLibrary';
import { saveHtmlArtifact, type HtmlArtifact } from './htmlArtifacts';

const command = (s: string) => s.trim().replace(/^(?:(?:hey\s+)?luna[, ]+)?(?:please[, ]+)?(?:(?:can|could|would) you\s+)?(?:please\s+)?/i, '').replace(/[.!?]+$/, '').trim();

export interface FilmAsk { subject: string; ofThis: boolean }

/** A request to make a film. A film jam on a machine is not one. */
export function filmRequest(words: string): FilmAsk | undefined {
  const input = command(words);
  if (/\b(?:film|video)\s+(?:jam|break|breaks|splice|tear|wrap|too thin)/i.test(input)) return;
  const made = /^(?:make|create|build|produce|give)\s+(?:(?:me|us)\s+)?(?:a\s+|an\s+|the\s+)?(?:short\s+)?(?:educational\s+|training\s+)?(?:film|video|movie|animation)(?:\s+(?:on|about|of|explaining|for))?\s*(.*)$/i.exec(input);
  if (!made) {
    if (/^animate(?:\s+(?:this|that|it|the chart))?$/i.test(input)) return { subject: '', ofThis: true };
    return;
  }
  const subject = made[1].replace(/^(?:me|us)\s+/i, '').trim();
  const ofThis = /^(?:this|these|it|the (?:chart|results?|findings?)|these results)$/i.test(subject);
  return { subject: ofThis ? '' : subject, ofThis };
}

/** A labelled example. Not a line, and not an OEE typed by hand. */
export const EXAMPLE_SHIFT = {
  sigmaMinutes: 480,
  goodPacks: 14000,
  economics: { crew: 4, wagePencePerHour: 1500, burdenThousandths: 1000, ratePerMin: 50 },
  structure: { breaksMinutes: 30, plannedChangeoverMinutes: 40, plannedCleanMinutes: 20 },
};

export function exampleShift(): LossEngineReport {
  return runLossEngine({
    sigmaMinutes: EXAMPLE_SHIFT.sigmaMinutes,
    goodPacks: EXAMPLE_SHIFT.goodPacks,
    economics: { ...EXAMPLE_SHIFT.economics },
    structure: { ...EXAMPLE_SHIFT.structure },
  });
}

const num = (n: number) => n.toLocaleString('en-GB');
const pct = (oee: number) => `${Math.round(oee * 1000) / 10}%`;

interface Scene { kicker: string; title: string; figure: string; body: string; say: string }

function teachingScenes(report: LossEngineReport): Scene[] {
  const available = report.availableMinutes ?? report.sigmaMinutes;
  const oee = pct(report.oee);
  const rate = EXAMPLE_SHIFT.economics.ratePerMin;
  return [
    {
      kicker: 'Teaching example',
      title: 'Not your line',
      figure: 'An example shift',
      body: 'Every number on this film was calculated. None of it was typed as an OEE.',
      say: 'This is a teaching example, not your line. The figures come from the loss engine.',
    },
    {
      kicker: 'Available time',
      title: 'What the shift had',
      figure: `${num(available)} min`,
      body: `${num(EXAMPLE_SHIFT.sigmaMinutes)} minutes on the clock, less ${num(EXAMPLE_SHIFT.structure.breaksMinutes)} for breaks, ${num(EXAMPLE_SHIFT.structure.plannedChangeoverMinutes)} for a planned changeover and ${num(EXAMPLE_SHIFT.structure.plannedCleanMinutes)} for a planned clean.`,
      say: `The shift is ${num(EXAMPLE_SHIFT.sigmaMinutes)} minutes. After breaks, the planned changeover and the planned clean, ${num(available)} minutes are available.`,
    },
    {
      kicker: 'One figure',
      title: 'Good packs against what the rate allows',
      figure: oee,
      body: `${num(rate)} packs a minute over ${num(available)} minutes would make ${num(report.expectedPacks)} packs. The example made ${num(EXAMPLE_SHIFT.goodPacks)} good packs.`,
      say: `At ${num(rate)} packs a minute, the available time allows ${num(report.expectedPacks)} packs. ${num(EXAMPLE_SHIFT.goodPacks)} good packs is an OEE of ${oee}.`,
    },
    {
      kicker: 'What it does not say',
      title: 'The packs that are missing',
      figure: `${num(report.shortPacks)} short`,
      body: 'The figure says how far the good packs sit from the rate. It does not say why.',
      say: `The example is ${num(report.shortPacks)} packs short. That is where the loss sits. It is not yet a cause.`,
    },
  ];
}

function findingScenes(title: string, finding: string): Scene[] {
  return [
    {
      kicker: 'From this conversation',
      title,
      figure: 'The chart’s finding',
      body: finding,
      say: finding,
    },
    {
      kicker: 'What it does not say',
      title: 'A finding is not a cause',
      figure: 'Still to investigate',
      body: 'The film says only what the saved result already says.',
      say: 'That is what the result shows. It does not by itself say why. I would ask for the records behind it, or for someone to stand at the machine.',
    },
  ];
}

function speakable(text: string): string {
  const plain = text
    .split('\n')
    .filter(line => line.trim() && !line.trim().startsWith('|'))
    .join(' ')
    .replace(/[#*_`]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  const sentence = plain.split(/(?<=[.!?])\s/)[0] ?? plain;
  return sentence.slice(0, 320);
}

function lessonDraft(subject: string) {
  const phrases = [`Make a lesson on ${subject}`, `Make a training guide on ${subject}`, `Make a presentation explaining ${subject}`];
  for (const phrase of phrases) {
    const request = writingRequest(phrase);
    const draft = request && libraryDocument(request);
    if (draft?.sections.length) return draft;
  }
  const wanted = subject.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
  if (!wanted) return;
  const hits = methodRecords().filter(record => {
    const names = [record.name.split(' — ')[0], ...record.aka];
    return names.some(name => {
      const key = name.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
      if (key.length < 3) return false;
      return key === wanted || key.includes(wanted);
    });
  });
  if (hits.length !== 1) return;
  const request = writingRequest(`Make a lesson on ${hits[0].name.split(' — ')[0]}`);
  return request && libraryDocument(request);
}

function lessonScenes(subject: string): Scene[] | undefined {
  const draft = lessonDraft(subject);
  if (!draft) return;
  const taught = draft.sections.slice(0, 6).flatMap((section, index) => {
    const say = speakable(section.text ?? '');
    if (!say) return [];
    return [{
      kicker: `Lesson · ${String(index + 1).padStart(2, '0')}`,
      title: section.heading || draft.title,
      figure: section.heading || draft.title,
      body: say,
      say,
    }];
  });
  if (!taught.length) return;
  return [
    {
      kicker: 'Teaching film',
      title: draft.title,
      figure: 'Not your line',
      body: 'A lesson from the method library. It is not a finding about your line, and it does not use your figures.',
      say: `This is a lesson about ${draft.title}. It is not your line, and it is not a finding from your figures.`,
    },
    ...taught,
  ];
}

/** What the film will show. Undefined when she has no lesson for that subject. */
export function filmPlan(ask: FilmAsk): { title: string; scenes: Scene[] } | undefined {
  if (ask.ofThis) return;
  if (!ask.subject || /oee|overall equipment effectiveness|example shift/i.test(ask.subject)) {
    return { title: 'Teaching film · an example shift', scenes: teachingScenes(exampleShift()) };
  }
  const scenes = lessonScenes(ask.subject);
  if (!scenes) return;
  return { title: `Film · ${scenes[0]?.title ?? ask.subject}`.slice(0, 80), scenes };
}

const esc = (s: string) => s.replace(/[&<>"']/g, c => ({ '&': '&', '<': '<', '>': '>', '"': '"', "'": '&#39;' })[c] as string);

export function filmHtml(title: string, scenes: Scene[]): string {
  const data = JSON.stringify(scenes).replace(/</g, '\\u003c');
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; img-src data:; script-src 'unsafe-inline'; base-uri 'none'; form-action 'none'"><title>${esc(title)}</title><style>
  :root{color-scheme:dark}*{box-sizing:border-box}body{margin:0;min-height:100vh;background:#07141c;color:#f4fcfa;font:20px/1.4 Inter,system-ui,sans-serif}
  main{max-width:880px;margin:auto;padding:clamp(20px,5vw,48px)}
  .k{letter-spacing:.14em;text-transform:uppercase;color:#7ce2d1;font-size:.75rem;font-weight:700}
  h1{font-size:clamp(2rem,6vw,3.4rem);line-height:1.05;letter-spacing:-.03em;margin:.3em 0}
  .fig{font-size:clamp(1.6rem,5vw,2.8rem);font-weight:700;letter-spacing:-.03em;margin:.1em 0}
  .body{color:#c9e4e2;max-width:40rem}
  .cap{min-height:4.5em;border-top:1px solid #24555c;margin-top:1.5em;padding-top:1em;font-size:1.15rem}
  .row{display:flex;gap:12px;align-items:center;margin-top:1.2em}
  button{font:inherit;background:#7ce2d1;color:#062028;border:0;border-radius:999px;padding:.55em 1.2em;font-weight:700}
  .dots{display:flex;gap:6px;flex:1} .dots i{height:4px;flex:1;background:#1d3c44;border-radius:4px} .dots i.on{background:#7ce2d1}
  </style></head><body><main>
  <p class="k" id="k"></p><h1 id="h"></h1><p class="fig" id="f"></p><p class="body" id="b"></p>
  <p class="cap" id="c" aria-live="polite"></p>
  <div class="row"><button type="button" id="play">Play</button><div class="dots" id="dots"></div></div>
  </main><script>const scenes=${data};let i=0,t=0;const q=s=>document.getElementById(s);
  const dots=q('dots');scenes.forEach((_,n)=>{const d=document.createElement('i');d.addEventListener('click',()=>show(n));dots.append(d)});
  function show(n){i=n;const s=scenes[n];q('k').textContent=s.kicker;q('h').textContent=s.title;q('f').textContent=s.figure;q('b').textContent=s.body;q('c').textContent=s.say;[...dots.children].forEach((d,k)=>d.classList.toggle('on',k<=n));if(window.speechSynthesis){window.speechSynthesis.cancel();const u=new SpeechSynthesisUtterance(s.say);u.lang='en-GB';window.speechSynthesis.speak(u)}}
  function stop(){clearTimeout(t);q('play').textContent='Play'}
  q('play').onclick=()=>{if(q('play').textContent==='Pause'){stop();window.speechSynthesis&&window.speechSynthesis.cancel();return}q('play').textContent='Pause';const step=()=>{show(i);i++;if(i>=scenes.length){stop();i=0;return}t=setTimeout(step,6500)};step()};
  show(0);</script></body></html>`;
}

export async function makeLessonFilm(conversationId: string, ask: FilmAsk): Promise<{ words: string; artifact?: HtmlArtifact }> {
  const study = await getStudy(conversationId);
  let title = 'Teaching film · an example shift';
  let scenes: Scene[] | undefined;
  let calculated = false;
  if (ask.ofThis) {
    const outs = study ? outputsOfConversation(study) : { results: [], charts: [] };
    const results = new Map(outs.results.map(r => [r.id, r]));
    let found: { title: string; finding: string } | undefined;
    for (const chart of [...outs.charts].reverse()) {
      const spec = chartNow(chart);
      const series = seriesOf(spec, results);
      if (!('why' in series) && series.finding) { found = { title: spec.title, finding: series.finding }; break; }
    }
    if (!found) return { words: 'There is no chart in this conversation yet. Ask for the figures first, or name the lesson you want filmed.' };
    title = `Film · ${found.title}`.slice(0, 80);
    scenes = findingScenes(found.title, found.finding);
    calculated = true;
  } else {
    const known = ask.subject ? findLibraryFilm(ask.subject) : undefined;
    if (known) {
      const at = Date.now();
      const savedReport: ConvReport = { id: uid(), title: known.title.slice(0, 80), form: 'presentation', version: 1, at, updated: at, sections: [], sourceNote: 'A film already in the library. Not a finding about a line.' };
      const artifact = await saveHtmlArtifact(conversationId, savedReport, libraryCard(known));
      return { artifact, words: `I have that in the library. It is “${known.title}”. ${known.about} It is not your line. Press Play on the card, or open it on YouTube.` };
    }
    const plan = filmPlan(ask);
    if (!plan) return { words: `I don’t have a lesson called “${ask.subject}”, so I haven’t made a film and I haven’t invented figures. Ask for a method I teach, such as 5S or the theory of constraints, or say make a film of this once a chart is in the conversation.` };
    title = plan.title;
    scenes = plan.scenes;
    calculated = !ask.subject || /oee|overall equipment effectiveness|example shift/i.test(ask.subject);
  }
  const at = Date.now();
  const savedReport: ConvReport = {
    id: uid(),
    title,
    form: 'presentation',
    version: 1,
    at,
    updated: at,
    sections: [],
    sourceNote: calculated ? 'A film made from calculated figures. A teaching example is not a finding about a line.' : 'A lesson filmed from the method library. Not a finding about a line.',
  };
  const artifact = await saveHtmlArtifact(conversationId, savedReport, filmHtml(title, scenes));
  const opening = scenes[0]?.say ?? '';
  return {
    artifact,
    words: calculated
      ? `I made “${artifact.title}”. ${opening} Press Play. The caption is the line I say, and the figures are the ones just calculated.`
      : `I made “${artifact.title}”. ${opening} Press Play. The caption is the lesson, not a figure from your line.`,
  };
}
