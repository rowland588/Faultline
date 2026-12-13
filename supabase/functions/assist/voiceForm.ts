// COPIED FROM src/lib by scripts/sync-assist.mjs — edit the source, then run it.
export type VoiceForm = 'fix' | 'found' | 'test' | 'install' | 'problem' | 'whys';

export interface VoiceContext {
  /** Today, as the phone sees it — "Friday" means the Friday after this. */
  today: string;
  /** Names already on the job, so a misheard "Brilor Pack" comes back as the
   *  supplier it plainly is. */
  machines?: string[];
  suppliers?: string[];
  /** The record the person is on, when there is one — with its account as it
   *  reads now, so a second note on the same record is worked into the first
   *  rather than stacked under it. */
  on?: { title?: string; machine?: string; result?: string };
}

export interface VoiceRequest {
  form: VoiceForm;
  /** Base64 audio. The phone sends 16 kHz mono WAV, which every model reads. */
  audio: string;
  mime?: string;
  context: VoiceContext;
}

export interface VoiceResult {
  /** What was said, word for word as near as the model can manage. */
  transcript: string;
  /** The form's fields, only the ones that were actually said. */
  fields: Record<string, unknown>;
  /** Anything said that does not belong in this form — never thrown away. */
  leftover?: string;
  /** True when the record already had an account and `fields.result` is the
   *  WHOLE account as it should now read (the old one with this note worked
   *  in), not just what was said this time. */
  merged?: boolean;
}

/* -------------------------------- the forms ------------------------------- */

const DATE = { type: 'STRING', description: 'ISO date YYYY-MM-DD, or empty when no day was said.' };
/* THINGS FOUND ALONG THE WAY. The test and install forms take them too, so one
   voice note on the day fills the result AND adds what was seen — "ran at 61,
   three leakers, the film tracked left" is a result and a note, said in one
   breath. They become "what we found" rows; nothing new is stored. */
const NOTES = (what: string) => ({
  type: 'ARRAY',
  items: {
    type: 'OBJECT',
    properties: {
      what: { type: 'STRING', description: what },
      owner: { type: 'STRING', description: 'Whose it is, if said; empty otherwise.' },
    },
    required: ['what'],
  },
});
/* No empty choice in the list: Gemini refuses a schema with one ("enum[3]:
   cannot be empty") — which silently broke voice on every fix, test and
   install step while the found-form, with no list, kept working. Not said
   means the field is left out, which tidy() already treats as not said. */
const OUTCOME = (words: string) => ({ type: 'STRING', enum: ['passed', 'failed', 'notRun'], description: words });

/** Per form: what it is for, and the fields it has. Only fields the app
 *  already stores — nothing here invents a place to put something. `account`
 *  names the field that carries the spoken account (default "result"): a
 *  second note on the same record is worked into it (promptFor). */
export const FORMS: Record<VoiceForm, { what: string; fields: Record<string, unknown>; account?: string }> = {
  fix: {
    what: 'a FIX: something on the line that has to be put right.',
    fields: {
      title: { type: 'STRING', description: 'What is being fixed, short, like a task title. E.g. "Replace sensor 2".' },
      machine: { type: 'STRING', description: 'Which machine, exactly as it appears in the machines list; empty if none said or none matches.' },
      problem: { type: 'STRING', description: 'The problem being fixed, in a sentence.' },
      withWhom: { type: 'STRING', description: 'Who is doing it — a supplier from the list, a person, or empty.' },
      plannedFor: DATE,
      result: { type: 'STRING', description: 'WHAT WAS DONE — the spoken account of the work on this fix, in clean sentences: what was done, what was found doing it, where it has got to. Any commentary about the work goes here.' },
      outcome: OUTCOME('passed = fixed; failed = tried and did not fix it; notRun = did not happen. Leave out when not said.'),
    },
  },
  found: {
    what: 'WHAT WE FOUND: observations written down on the floor. Split separate things into separate notes.',
    fields: { notes: NOTES('One thing seen, one short sentence.') },
  },
  test: {
    what: 'the DAY of a TEST: what was actually run and how it went.',
    fields: {
      product: { type: 'STRING', description: 'The product actually run, if said.' },
      ranOn: DATE,
      result: { type: 'STRING', description: 'WHAT HAPPENED — the spoken account of the test in clean sentences, keeping every measurement said (speeds, counts, times). Any commentary about how it ran goes here.' },
      outcome: OUTCOME('passed; failed = ran and did not pass; notRun = did not happen. Leave out when not said.'),
      notes: NOTES('A separate thing SEEN during the test — a fault, a leak, a part missing — one per note. Not the result itself; empty when none.'),
    },
  },
  install: {
    what: 'a STEP at one of a machine’s gates — installing it, setting it up, or handing it over: one stage of that work.',
    fields: {
      result: { type: 'STRING', description: 'WHAT WAS DONE — the spoken account of this install step in clean sentences: what was done, and anything that stopped it. Any commentary about the work goes here.' },
      ranOn: DATE,
      plannedFor: { type: 'STRING', description: 'ISO date it is now planned for, if a new day was said; empty otherwise.' },
      withWhom: { type: 'STRING', description: 'Who is doing it, if said.' },
      outcome: OUTCOME('passed = done; failed = hit a problem; notRun = did not happen. Leave out when not said.'),
      notes: NOTES('A separate thing FOUND doing it — a part missing, a wrong drawing, a snag — one per note. Not what was done; empty when none.'),
    },
  },
  /* THE "HIT A PROBLEM" SHEET (ui/WhyMoved ProblemForm), box for box. Rowland,
     4 October: "allow me to speak inside that sheet, in the correct boxes." */
  problem: {
    what: 'a PROBLEM a stage of a machine’s install, set-up or handover has hit: what happened, whether it pushes the stage’s finish, and whether a fix is being booked.',
    account: 'why',
    fields: {
      why: { type: 'STRING', description: 'WHAT HAPPENED — the problem in clean sentences: what went wrong, what was found, what it is waiting on. Any commentary about the problem goes here.' },
      pushesTo: { type: 'STRING', description: 'ISO date the stage will now FINISH, if a new finish day was said ("it will be Friday now", "pushes it to the 12th"); empty when not said or when it does not move.' },
      fix: { type: 'BOOLEAN', description: 'true only when they said a fix is being booked or someone is coming to fix it; leave out otherwise.' },
      fixOn: { type: 'STRING', description: 'ISO date agreed for the fix, if one was said; empty otherwise.' },
    },
  },
  /* SAY THE WHYS (docs/SIXM.md, the working method): one note — "blade
     snapped because it was blunt, because it wasn't changed, because there's
     no interval" — split into the chain of answers, in order. */
  whys: {
    what: 'the FIVE WHYS on one problem: a chain of answers, each the reason for the one before it.',
    fields: {
      chain: { type: 'ARRAY', items: { type: 'STRING' }, description: 'Each answer in order, from the first reason the problem happens to the deepest; one short sentence each.' },
      bone: { type: 'STRING', enum: ['people', 'machine', 'method', 'material', 'measurement', 'environment'], description: 'Which of the six the deepest answer belongs to; leave out when unsure.' },
    },
  },
};

/** The field that carries the spoken account on this form, if it has one. */
export const accountOf = (form: VoiceForm): string | undefined =>
  FORMS[form].account ?? (FORMS[form].fields.result ? 'result' : undefined);

export function schemaFor(form: VoiceForm): Record<string, unknown> {
  const f = FORMS[form];
  return {
    type: 'OBJECT',
    properties: {
      transcript: { type: 'STRING', description: 'Everything that was said, word for word.' },
      fields: { type: 'OBJECT', properties: f.fields },
      leftover: { type: 'STRING', description: 'Anything said that does not belong in this form. Empty if nothing.' },
    },
    required: ['transcript', 'fields'],
  };
}

/* THE WHYS are said on a running line, not an install, and have no day in
   them: the setting and the record are said their own way for them, and how
   to split the chain is said in place of the dates. */
const WHYS_SAY = [
  'Split what they said into the chain of answers, in order, each the reason for the one before: the first is why the problem happens, the last is the deepest reason they gave.',
  'One answer per reason, a short sentence each, starting with a capital letter. Drop "because", "so" and "that\'s because"; keep every fact, name and number they said.',
  'If they gave only one reason, the chain has one answer. Do not add a reason they did not say, and do not reword one into something else.',
  'For "bone", pick the one of the six the LAST answer belongs to: people (who runs it, and whether they can), machine (the equipment that does the work), method (the way the work is done — changeovers, standards, cleaning, the plan), material (the product, and what it is made and packed with), measurement (how the work is checked and counted), environment (the conditions around the line). Leave it out when unsure.',
];

export function promptFor(form: VoiceForm, ctx: VoiceContext): string {
  const list = (label: string, xs?: string[]) => (xs && xs.length ? `${label}: ${xs.join('; ')}.` : '');
  const whys = form === 'whys';
  return [
    whys
      ? 'You are reading a voice note recorded on a factory floor in the UK by a team finding the root cause of a problem on a running production line.'
      : 'You are reading a voice note recorded on a factory floor during the installation and commissioning of packaging machinery in the UK.',
    `The person is filling in ${FORMS[form].what}`,
    'Return ONLY the fields that were actually said. Leave a field empty rather than guess.',
    'Speech recognition mangles names. When a name sounds like one on these lists, use the list spelling exactly.',
    list('Machines on this job', ctx.machines),
    list('Suppliers and people on this job', ctx.suppliers),
    ctx.on?.title
      ? whys
        ? `The problem is "${ctx.on.title}"${ctx.on.machine ? ` on the ${ctx.on.machine}` : ''}.`
        : `They are on the record "${ctx.on.title}"${ctx.on.machine ? ` for the ${ctx.on.machine}` : ''}.`
      : '',
    whys ? WHYS_SAY.join('\n') : `Today is ${ctx.today}. Turn "today", "tomorrow", "Friday" and the like into ISO dates from today.`,
    /* TALKING IS THE WRITING. Rowland: "the entire principle is talk instead
       of writing". On a record the person chose, what they say is about it. */
    accountOf(form) ? `An account always belongs in "${accountOf(form)}": how it went, what happened, what is worrying them, what comes next. When unsure, it belongs in "${accountOf(form)}". Only something plainly about a DIFFERENT machine or record goes in "leftover", word for word — never drop it.` : 'Anything said that does not belong in this form goes in "leftover", word for word — never drop it.',
    accountOf(form) ? `Write "${accountOf(form)}" as clean sentences in the speaker's own words: drop the ums, false starts and repeats, fix obvious mis-hearings, keep every fact, name and number they said.` : '',
    /* SPEAKING AGAIN FOR THE SAME RECORD. Rowland: "if I have to speak again
       for the same section, intelligence must make sense of what I am
       saying." The account as it stands goes with the recording; what comes
       back is the account as it should now read. */
    ctx.on?.result?.trim() && accountOf(form)
      ? `This record's account already reads:\n«${ctx.on.result.trim()}»\nIn "${accountOf(form)}", return the WHOLE account as it should now read: what was already there with what was just said worked in. Where the speaker corrects something, the correction replaces it; something said again is said once; nothing already there is dropped unless they corrected it. Keep it in the order things happened.`
      : '',
    'British English. Do not add anything that was not said.',
  ].filter(Boolean).join('\n');
}

/** Tidy what came back into exactly the form's fields, strings trimmed and
 *  empty ones dropped — so the screen never offers to write a blank over a
 *  value that was there. */
export function tidy(form: VoiceForm, raw: unknown): VoiceResult {
  const r = (raw ?? {}) as { transcript?: unknown; fields?: Record<string, unknown>; leftover?: unknown };
  const str = (v: unknown) => (typeof v === 'string' ? v.trim() : '');
  const out: Record<string, unknown> = {};
  const given = r.fields ?? {};
  for (const k of Object.keys(FORMS[form].fields)) {
    const v = given[k];
    if (k === 'fix') { if (v === true) out.fix = true; continue; }
    /* The whys: each answer trimmed, a leading "because" the reader kept
       dropped, blanks gone — and the bone only when it is one of the six. */
    if (k === 'chain') {
      const chain = (Array.isArray(v) ? v : []).map(x => str(x).replace(/^(and\s+)?(because|'?cause|'?cos)\s+(of\s+)?/i, '').trim())
        .filter(Boolean).map(x => x[0].toUpperCase() + x.slice(1));
      if (chain.length) out.chain = chain;
      continue;
    }
    if (k === 'bone') {
      const b = str(v).toLowerCase();
      if (['people', 'machine', 'method', 'material', 'measurement', 'environment'].includes(b)) out.bone = b;
      continue;
    }
    if (k === 'notes' && Array.isArray(v)) {
      const notes = v.map(n => ({ what: str((n as { what?: unknown }).what), owner: str((n as { owner?: unknown }).owner) }))
        .filter(n => n.what);
      if (notes.length) out.notes = notes;
      continue;
    }
    const s = str(v);
    if (!s) continue;
    if ((k === 'ranOn' || k === 'plannedFor' || k === 'pushesTo' || k === 'fixOn') && !/^\d{4}-\d{2}-\d{2}$/.test(s)) continue;
    if (k === 'outcome' && !['passed', 'failed', 'notRun'].includes(s)) continue;
    out[k] = s;
  }
  const leftover = str(r.leftover);
  return { transcript: str(r.transcript), fields: out, ...(leftover ? { leftover } : {}) };
}

/** tidy(), and whether the account that came back is the whole merged one. */
export function tidyFor(form: VoiceForm, raw: unknown, ctx: VoiceContext): VoiceResult {
  const r = tidy(form, raw);
  const k = accountOf(form);
  return ctx.on?.result?.trim() && k && typeof r.fields[k] === 'string' ? { ...r, merged: true } : r;
}
