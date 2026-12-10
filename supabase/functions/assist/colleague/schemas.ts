// COPIED FROM src/capabilities by scripts/sync-assist.mjs — edit the source, then run it.
// The capabilities as Claude's tool definitions — what AI Mode's colleague may ask the app to do.
// SELF-CONTAINED on purpose: no imports, so the `assist` gateway can copy this file under Deno and refuse,
// server-side, any call whose name is not here or whose input does not fit its schema. The registry
// (src/capabilities/registry.ts) carries the same names and kinds; its test holds the two together.

export type CapabilityKind = 'read' | 'write' | 'local';

export interface CapabilitySchema {
  name: string;
  kind: CapabilityKind;
  description: string;
  input_schema: Record<string, unknown>;
}

const HOW_KNOWN_SAID = ['observed', 'reported', 'measured', 'imported', 'system', 'calculated', 'estimated', 'hypothesised', 'unknown'];

const str = (description: string, maxLength = 400) => ({ type: 'string', description, maxLength });
const obj = (properties: Record<string, unknown>, required: string[] = []) => ({
  type: 'object',
  properties,
  required,
  additionalProperties: false,
});

const COLUMN = obj({
  name: str('A name: lower-case words joined by underscores', 40),
  label: str('Its words', 120),
  type: { type: 'string', enum: ['text', 'number', 'choice'] },
  unit: str('Its unit', 20),
  options: { type: 'array', maxItems: 30, items: { type: 'string', maxLength: 80 } },
  required: { type: 'boolean' },
}, ['label', 'type']);
const FIELD = obj({
  name: str('A name: lower-case words joined by underscores; made from the label when left out', 40),
  label: str('Its words, as the person says them', 120),
  type: { type: 'string', enum: ['text', 'number', 'choice', 'list'] },
  unit: str('Its unit, e.g. "min"', 20),
  options: { type: 'array', maxItems: 30, items: { type: 'string', maxLength: 80 }, description: 'A choice\'s options' },
  columns: { type: 'array', maxItems: 12, items: COLUMN, description: 'A list\'s columns' },
  required: { type: 'boolean', description: 'Needed before it is made' },
}, ['label', 'type']);

/* FIGURES WORKED FROM A QUESTION'S MEASURES (22 November, lib/workbook/derive — docs/LUNA-ANALYSIS.md A3): a rate, a share, a change,
   a running total, a rank — on every group and on the totals, in the question itself, where it used to be a work_out a group. The one
   property is shared by the two question tools. */
const DERIVE = {
  type: 'array', maxItems: 4,
  description: 'No work_out per group. Actual % of target: sum both, ratio a:0 b:1 format:percent. Month change: sum by month, change and pct_change a:0.',
  items: obj({ as: str('Its name', 60), op: { type: 'string', enum: ['ratio', 'difference', 'product', 'share', 'change', 'pct_change', 'running', 'running_share', 'rank'] }, a: { type: ['integer', 'string'], description: 'A measure’s position (0 first) or a derived name' }, b: { type: ['integer', 'string'] }, format: { type: 'string', enum: ['percent'] } }, ['as', 'op', 'a']),
};

/* PARTS OF A DATE AS COLUMNS (22 November 2026 — docs/LUNA-ANALYSIS.md, G4 slice A2; lib/workbook/parts): "are Mondays worse?",
   "which hour do we lose most?", "by quarter" — a date's weekday, hour, quarter (and its day, week, month, year) as a column of the
   question, to group by, filter on or match a lookup by. Shared by the two question tools. */
const PARTS = {
  type: 'array', maxItems: 4,
  description: 'A date column’s part (“are Mondays worse?”, “which hour?”, by quarter) as a column named `as` — group by it, filter on it, match a lookup by it.',
  items: obj({ as: str('Its name', 60), column: str('The date column', 120), part: { type: 'string', enum: ['day', 'week', 'month', 'quarter', 'year', 'hour', 'weekday'] } }, ['as', 'column', 'part']),
};

/* WHICH GROUPS ARE SHOWN (22 November 2026 — docs/LUNA-ANALYSIS.md, G4 slice A6; lib/workbook/groups): "which lines lost more than an
   hour?" — a condition on a group's figure; "the top three reasons on each line" — the top few within each group, the rest of each
   brought together, where one cut gave the fifty biggest pairs with whole lines missing. Shared by the two question tools. */
const HAVING = {
  type: 'array', maxItems: 3,
  description: 'Only the groups whose figure meets this (“lines that lost over an hour”); totals stay of every row.',
  items: obj({ of: { type: ['integer', 'string'], description: 'A figure’s position or name' }, op: { type: 'string', enum: ['gt', 'gte', 'lt', 'lte', 'eq', 'ne', 'between'] }, value: { type: 'number' }, from: { type: 'number' }, to: { type: 'number' } }, ['of', 'op']),
};
const TOP = { ...obj({ n: { type: 'integer', minimum: 1, maximum: 20 } }, ['n']), description: 'With TWO things grouped by: the n largest of the second within EACH of the first (“top three reasons on each line”), the rest of each as (others).' };

const LOOKUP_SIDE = {
  as: str('Its name in this question', 60),
  source: str('The other source’s id (stops:…, a register file, production:all)', 120),
  sheet: str('When source is a workbook: which sheet; or another sheet of the same workbook', 120),
  match: { type: ['string', 'array'], maxLength: 120, maxItems: 3, items: { type: 'string', maxLength: 120 }, description: 'This side’s field(s) holding the key — up to three together' },
  on: { type: ['string', 'array'], maxLength: 120, maxItems: 3, items: { type: 'string', maxLength: 120 }, description: 'The other side’s field for each, one for one' },
  take: { anyOf: [{ type: 'string', maxLength: 120 }, obj({ op: { type: 'string', enum: ['sum', 'avg', 'min', 'max', 'count', 'only'] }, column: { type: 'string', maxLength: 120 } }, ['op', 'column'])], description: 'The field to bring back — or { op, column } to bring its rows together for each key first' },
  parts: { type: 'array', maxItems: 4, items: { type: 'object' }, description: 'As PARTS, of that side’s dates' },
};
const LOOKUPS_DATA = { type: 'array', maxItems: 4, description: 'Values from another source by what each row holds — use source (and sheet when it is a workbook); the other side is brought together by its key first.', items: obj(LOOKUP_SIDE, ['as', 'match', 'on', 'take']) };
const CALCS = { type: 'array', maxItems: 4, description: 'A sum worked on each row — a field times, divided by, plus or minus another field or a number; never work it out yourself.', items: obj({ as: str('Its name', 60), a: str('A field', 120), op: { type: 'string', enum: ['*', '/', '+', '-'] }, b: { type: ['string', 'number'], description: 'A field, or a number' } }, ['as', 'a', 'op', 'b']) };

const MEASURE_OPS = ['sum', 'avg', 'min', 'max', 'count', 'distinct', 'median', 'p10', 'p25', 'p75', 'p90', 'stdev'] as const;
const MEASURES = { type: 'array', minItems: 1, maxItems: 6, items: obj({ op: { type: 'string', enum: [...MEASURE_OPS] }, column: str('The field (count may have none: rows)', 120) }, ['op']) };

/* A REPORT'S SECTION — one, or (22 November, the audit's limit 5) all of a report's sections together in one call. */
const REPORT_SECTION = obj({
  kind: { type: 'string', enum: ['summary', 'finding', 'chart', 'table', 'recommendation', 'text', 'process'] }, heading: str('Its heading', 140), text: str('Its words', 6000),
  chartId: str('The chart', 40), resultId: str('The result', 40),
  studyId: str('The study whose control chart or capability plot this slide shows', 80),
  picture: { type: 'string', enum: ['control', 'capability'], description: 'The study page\'s own picture. Do not type its limits or its readings.' },
  evidence: { type: 'array', maxItems: 10, items: { type: 'string', maxLength: 40 } },
  by: { type: 'string', enum: ['luna', 'person'] },
});

export const CAPABILITY_SCHEMAS: CapabilitySchema[] = [
  // ── Reads: run at once ───────────────────────────────────────────────────────
  {
    name: 'find',
    kind: 'read',
    description: 'Find lines, machines, projects, problems and tools by words, the way the app\'s search does. Use it to turn a name the person said into a record id before anything else.',
    input_schema: obj({ words: str('What to look for, e.g. "line 3 wrapper"', 120), client: str('Only this client\'s lines', 120) }, ['words']),
  },
  {
    name: 'line_state',
    kind: 'read',
    description: 'A production line as it stands: its machines in flow order, its open problems (priority, owner, due, late), its programs to prove, each tool\'s latest finding in the tool\'s own sentence, and the line\'s facts (shifts, crew, rate).',
    input_schema: obj({ lineId: str('The line\'s id (from find)', 80) }, ['lineId']),
  },
  {
    name: 'list_problems',
    kind: 'read',
    description: 'Problems on the register, filtered by line, machine or project and by open, late or critical, with the register\'s own sentence.',
    input_schema: obj({
      lineId: str('Only this line', 80),
      machine: str('Only this machine (its name)', 120),
      projectId: str('Only this project', 80),
      which: { type: 'string', enum: ['open', 'late', 'critical', 'all'], description: 'Which problems; open by default' },
    }),
  },
  {
    name: 'overdue_actions',
    kind: 'read',
    description: 'What is late and what is due in the next days, by person and by line or project — the Actions page\'s own rows.',
    input_schema: obj({
      lineId: str('Only this line', 80),
      projectId: str('Only this project', 80),
      who: str('Only this person\'s', 120),
      days: { type: 'integer', minimum: 1, maximum: 60, description: 'How many days ahead counts as due soon; 7 by default' },
    }),
  },
  {
    name: 'project_state',
    kind: 'read',
    description: 'A project: its method, where it is on its journey, what needs attention and its tools\' findings.',
    input_schema: obj({ projectId: str('The project\'s id (from find)', 80) }, ['projectId']),
  },
  {
    name: 'story_state',
    kind: 'read',
    description: 'The client\'s story so far: the four figures (found, biggest loss, being fixed, proved), what has happened since the last update, and the client\'s brief with each of its asks and the evidence against it (found, being done, proved, still to show — the tool that would show it).',
    input_schema: obj({}),
  },
  {
    name: 'list_calculators',
    kind: 'read',
    description: 'The calculators the app has, each with its key, title and the inputs it needs (name, label, unit). Use before run_calculator.',
    input_schema: obj({ words: str('Only calculators whose title or purpose holds these words', 120) }),
  },
  {
    name: 'run_calculator',
    kind: 'read',
    description: 'Run one of the app\'s calculators on figures the person gave, and return its own sentence, tiles and money. The only way to work out a figure — never calculate one yourself. Missing inputs are named back.',
    input_schema: obj({
      key: str('The calculator\'s key (from list_calculators)', 80),
      inputs: { type: 'object', description: 'Input name → value, as list_calculators names them', additionalProperties: { type: ['number', 'string'] } },
    }, ['key', 'inputs']),
  },
  {
    name: 'tool_records',
    kind: 'read',
    description: 'The tool records (studies, logs, calculations) on a line or in a project, each with what it found in the tool\'s own sentence.',
    input_schema: obj({ lineId: str('The line\'s id', 80), projectId: str('The project\'s id', 80) }),
  },
  {
    name: 'tool_catalogue',
    kind: 'read',
    description: 'The tools that can be filled by talking — SMED, the calculators, the documents, the check logs and the registers — each with its kind, key, title and what it is for. Give key (and kind) for that one tool with its fields (name, label, type, unit, required). Use it to pick the tool that fits what the person describes and to know what to ask for.',
    input_schema: obj({
      words: str('Words for what the person describes, e.g. "changeover"', 120),
      key: str('One tool\'s key, for its fields', 80),
      kind: { type: 'string', enum: ['calc', 'doc', 'check', 'scored', 'smed'], description: 'The kind of tool' },
    }),
  },
  {
    name: 'draft_state',
    kind: 'read',
    description: 'What a draft being built in this conversation holds: each field captured with its value and how it is known (and what a correction replaced), what is still missing, and a custom sheet\'s metrics as the app works them. Pass the projectId to find your unfinished documents from earlier conversations on that project. Use its draftId and projectId to continue the original. Use it when the person asks what has been captured or what is missing.',
    input_schema: obj({ projectId: str('The operational project for a document started in an earlier chat', 80), draftId: str('The draft\'s id; every draft when left out', 80) }),
  },
  // ── Local: change only the conversation or the device, no confirmation ───────
  {
    name: 'recall',
    kind: 'read',
    description: 'Look back through the person\'s earlier conversations — AI Mode\'s (each subject, the notes with how each was known, what the person said) and Line Talk\'s — for these words, the best match first and the newest first among equals, each with its day and conversation. Use it whenever the person refers back ("what did we say about the wrapper", "last week you said", "remind me what we found", "what did we agree on the nut cleandown", "last metal fail"), before answering from memory. Only the conversations about this client\'s lines come back.',
    input_schema: obj({
      words: str('What to look for, e.g. "wrapper film splice"', 120),
      limit: { type: 'integer', minimum: 1, maximum: 20, description: 'How many to bring back; 8 by default' },
    }, ['words']),
  },
  {
    name: 'set_focus',
    kind: 'local',
    description: 'Make a subject the current thread of the conversation (an existing thread with the same scope or title, else a new one); the one that was current is parked. Use whenever the subject changes.',
    input_schema: obj({
      title: str('The thread\'s title in a few words, e.g. "Line 3 lost output"', 120),
      scope: obj({
        lineId: str('A line', 80),
        projectId: str('A project', 80),
        problemId: str('A problem', 80),
        storyId: str('A story', 80),
      }),
    }, ['title']),
  },
  {
    name: 'park_focus',
    kind: 'local',
    description: 'Park the current thread of the conversation, to come back to later.',
    input_schema: obj({}),
  },
  {
    name: 'record_observation',
    kind: 'local',
    description: 'Note something on the current thread, saying how it is known. Never "verified" — only a person says that.',
    input_schema: obj({
      text: str('What was seen, said or measured', 1000),
      how: { type: 'string', enum: HOW_KNOWN_SAID, description: 'How it is known' },
      threadId: str('A thread other than the current one', 80),
    }, ['text', 'how']),
  },
  {
    name: 'start_timer',
    kind: 'local',
    description: 'Start a timer on the person\'s device, e.g. to come back to a line after a run.',
    input_schema: obj({
      minutes: { type: 'integer', minimum: 1, maximum: 240, description: 'Minutes from now' },
      label: str('What it is for', 120),
    }, ['minutes', 'label']),
  },
  {
    name: 'remind_me',
    kind: 'local',
    description: 'Keep a reminder for a calendar day on this device, shown on Luna’s page when that day comes ("remind me tomorrow to look at the wrapper"). when is YYYY-MM-DD, today or a day still to come, at most 90 days ahead. Never a Faultline action, never a note on a problem, never an overnight job. A short timer ("in twenty minutes") is start_timer, not this. Honest: it shows when they open Luna on or after that day; it does not fire while the app is shut.',
    input_schema: obj({
      when: str('The day, YYYY-MM-DD', 10),
      what: str('What to remind them of, in their words', 200),
    }, ['when', 'what']),
  },
  {
    name: 'save_project_observation', kind: 'write',
    description: 'When asked to save something seen or reported on a visit to the current project, offer to record the person’s words in Project overview. An observation is distinct from a measurement or a confirmed cause.',
    input_schema: obj({ text: str('What was observed or reported', 3000) }, ['text']),
  },
  {
    name: 'archive_luna_project', kind: 'write',
    description: 'When the person says delete or archive a project, archive the whole project after confirmation. Reversible. Omit name for the current project.',
    input_schema: obj({ name: str('Exact project name if another project was specified', 120) }),
  },
  {
    name: 'restore_luna_project', kind: 'write',
    description: 'Restore an archived project and all its work after confirmation.',
    input_schema: obj({ name: str('Exact project name, or omit for current project', 120) }),
  },
  {
    name: 'compose_project_tools', kind: 'write',
    description: 'Save the agreed tool set on the linked Luna project. Any openable catalogue tool, by id (FC-012), registry key or exact label — not only the method’s defaults. Replaces the saved set. Use it in the same request as start_project when the person names the tools or asks you to do an analysis.',
    input_schema: obj({ toolIds: { type: 'array', items: { type: 'string' }, minItems: 1, maxItems: 20 } }, ['toolIds']),
  },
  {
    name: 'action_outcomes', kind: 'read',
    description: 'When asked whether an action worked, reduced a named loss or held, read the current project’s exact action, baseline, follow-up, production dates, owner, sample and limits. Use for voice and text. Without an ID, lists actions and eligible saved shift IDs.',
    input_schema: obj({ actionId: str('Action ID in this project', 80) }),
  },
  {
    name: 'link_action_outcome', kind: 'write',
    description: 'Link saved shift evidence to an action after confirmation. Use source IDs from action_outcomes. Dates are actual operating dates and appliedOn is when the change happened. Use only product mix and dates supplied by the user or source; omit unknowns.',
    input_schema: obj({ actionId:str('Project action ID',80),metric:{type:'string',enum:['oee','good_rate','loss_rate']},baselineId:str('Baseline shift ID',80),followupId:str('Follow-up shift ID',80),
      appliedOn:str('Implementation date, YYYY-MM-DD',10),baselineDate:str('Baseline production date, YYYY-MM-DD',10),followupDate:str('Follow-up production date, YYYY-MM-DD',10),
      baselineProduct:str('Recorded baseline product mix',120),followupProduct:str('Recorded follow-up product mix',120),lossReason:str('Exact saved loss reason code, or label for uncoded rows',120) },['actionId','metric','baselineId']),
  },
  {
    name: 'project_kpi', kind: 'read',
    description: 'Are we improving? Read this project’s tracked shift OEE, baseline and latest source, or return available baseline shift IDs.',
    input_schema: obj({}),
  },
  {
    name: 'track_project_dashboard', kind: 'write',
    description: 'Monitor a project live HTML dashboard’s workbook or tool KPIs. Saves its code-generated figures as baselines. Use project_kpi for latest readings.',
    input_schema: obj({ artifactId: str('Live dashboard artifact ID', 80) }, ['artifactId']),
  },
  {
    name: 'track_project_oee', kind: 'write',
    description: 'Track OEE against a baseline shift from project_kpi. Future shifts on the same line refresh the comparison.',
    input_schema: obj({ baselineId: str('Saved baseline shift id from project_kpi', 80) }, ['baselineId']),
  },
  {
    name: 'start_luna_project',
    kind: 'local',
    description: 'Start a named Luna project for this conversation and its sources. Ask for its title if missing. For a method engagement, proceed to start_project with linkToLuna after establishing the lines and method.',
    input_schema: obj({ name: str('Project title', 80), goal: str('The agreed improvement goal', 800), customer: str('Customer only when named or already attached to the work. Otherwise personal.', 120) }, ['name']),
  },
  {
    name: 'move_into_workspace',
    kind: 'local',
    description: 'Move this chat and its files into a Luna workspace — a named folder of this customer\'s data, never a Faultline project. Use it when they want the chat filed with a named piece of work (put this with Night shift, file this under packing, keep this in a workspace). Creates or matches this customer\'s folder and stamps the chat and its attached files. name is the workspace\'s name; folderId is an existing one; out moves them out. Without a name, ask once. Never another customer\'s, never an archived customer\'s. Take the intent, not a magic phrase. The drawer uses the same move.',
    input_schema: obj({
      name: str('The workspace\'s name, e.g. "Night shift"', 80),
      folderId: str('An existing workspace id', 80),
      sourceId: str('A file to move on its own', 80),
      conversationId: str('A conversation other than the current one', 80),
      out: { type: 'boolean', description: 'Move out of the workspace' },
    }),
  },
  {
    name: 'open_page',
    kind: 'local',
    description: 'Open a page of the app beside the conversation, so the person SEES what they asked for (an href from a ref, starting "/"). Use it whenever they ask to see, open or go to a page; say in one line what is on it. The main pages: "/" Luna home · "/today" Today · "/projects" Projects · "/actions" Actions · "/snags" Problems · "/tools" Tools · "/machines" every machine · "/library" Library (papers and photos) · "/factory" the Factory, its lines and Set up ("/factory?customer=manage" Customers) · "/factory/data" Data connections · "/logs" check Logs · "/templates" My templates · "/ai/contacts" email Contacts · "/ai/conversation" Conversation mode. A line is "/lines/<lineId>" (tabs ?view=machines|actions|tools|reports|projects|logs|performance|setup; its report "/lines/<lineId>/report"); a project is "/project/<projectId>" (and /actions, /journey, /plan, /report). Never invent an id: take it from a ref or the page beside you.',
    input_schema: obj({ href: str('The page, e.g. "/lines/abc"', 300) }, ['href']),
  },
  {
    name: 'start_draft',
    kind: 'local',
    description: 'Start filling an existing tool from the conversation (from tool_catalogue): a draft kept on the conversation, never a record until make_record is confirmed. Its line and project default to the current thread\'s. Returns its draftId, its fields and what is missing.',
    input_schema: obj({
      kind: { type: 'string', enum: ['calc', 'doc', 'check', 'scored', 'smed'], description: 'The kind of tool' },
      key: str('The tool\'s key', 80),
      title: str('A name for this one, e.g. "Line 2A changeovers"', 120),
      lineId: str('The line it is on', 80),
      projectId: str('The project it is in', 80),
    }, ['kind', 'key']),
  },
  {
    name: 'resume_document',
    kind: 'local',
    description: 'Continue an existing saved document by its studyId, including a project charter. Returns a draftId for fill_draft; filling changes only the named fields in the existing record, with no duplicate. Use when the person asks to finish or correct a document already saved, including one made in an earlier conversation.',
    input_schema: obj({ studyId: str('The saved document id from read_record, tool_records or resolve_record', 80) }, ['studyId']),
  },
  {
    name: 'fill_draft',
    kind: 'local',
    description: 'Put what the person said into a draft\'s fields — every value exactly as they said it, with how it is known; never a value they did not give, never a figure you worked out. A value given again for a field is a correction: it replaces the old one, which is kept beside it. Returns what was kept, corrected, refused and what is still missing.',
    input_schema: obj({
      projectId: str('The operational project for a document started in an earlier chat', 80), draftId: str('The draft\'s id', 80),
      values: {
        type: 'array', minItems: 1, maxItems: 30,
        items: obj({
          field: str('The field\'s name', 80),
          value: { description: 'The value as said: a number in the field\'s unit, words, a choice\'s value — or, for a list field, one row (an object of its columns, or words for its first column) to ADD, or an array of rows to REPLACE the list', anyOf: [{ type: 'string', maxLength: 2000 }, { type: 'number' }, { type: 'object', additionalProperties: { type: ['string', 'number'] } }, { type: 'array', maxItems: 200, items: { anyOf: [{ type: 'string', maxLength: 400 }, { type: 'number' }, { type: 'object', additionalProperties: { type: ['string', 'number'] } }] } }] },
          how: { type: 'string', enum: HOW_KNOWN_SAID, description: 'How it is known' },
          said: str('The person\'s own words for it', 300),
        }, ['field', 'value', 'how']),
      },
    }, ['draftId', 'values']),
  },
  {
    name: 'adapt_draft',
    kind: 'local',
    description: 'Add fields or sections to THIS record only (the tool itself is unchanged), or leave out one of the tool\'s own optional fields. A field the tool needs is never taken off.',
    input_schema: obj({
      draftId: str('The draft\'s id', 80),
      add: {
        type: 'array', maxItems: 20,
        items: obj({ section: str('The section it goes under', 80), field: FIELD }, ['field']),
      },
      remove: { type: 'array', maxItems: 20, items: { type: 'string', maxLength: 80 }, description: 'Names of fields to take off' },
    }, ['draftId']),
  },
  {
    name: 'create_sheet',
    kind: 'local',
    description: 'Build the sheet the work needs when no premade tool is the right instrument: sections of fields, and metrics the app works out itself — a sum, average, ratio (first ÷ second; unit "%" for a percentage), difference (first − second) or count over named fields (a list field\'s number column as "list.column"). No formulas. A draft until make_record is confirmed. A step, a place, or a machine they did not name is not added.',
    input_schema: obj({
      title: str('The sheet\'s title', 120),
      purpose: str('What it is for, in a sentence', 400),
      sections: {
        type: 'array', minItems: 1, maxItems: 12,
        items: obj({ title: str('The section\'s title', 120), fields: { type: 'array', minItems: 1, maxItems: 30, items: FIELD } }, ['title', 'fields']),
      },
      metrics: {
        type: 'array', maxItems: 12,
        items: obj({
          name: str('The metric\'s name', 80),
          kind: { type: 'string', enum: ['sum', 'average', 'ratio', 'difference', 'count'] },
          of: { type: 'array', minItems: 1, maxItems: 20, items: { type: 'string', maxLength: 80 }, description: 'The field names it reads, in order' },
          unit: str('Its unit, e.g. "%" or "min"', 20),
        }, ['name', 'kind', 'of']),
      },
      lineId: str('The line it is on', 80),
      projectId: str('The project it is in', 80),
    }, ['title', 'purpose', 'sections']),
  },
  // ── Writes: shown as a card, run only when the person confirms ───────────────
  {
    name: 'assign_action', kind: 'write',
    description: 'Assign an actual action to a named person on a line. When asked to act on a finding, supply its saved result ID. Ask for any missing owner or ambiguous line. A discussion creates no action. For a team action tracker, call this once for each action they name, then they use Actions. Read overdue_actions for what is already open. Never delete an action.',
    input_schema: obj({what:str('The work requested',600),owner:str('The person responsible',120),lineId:str('The line ID',80),resultId:str('Evidence result from this conversation',80),due:str('Due date YYYY-MM-DD',10)}, ['what','owner']),
  },
  {
    name: 'raise_problem',
    kind: 'write',
    description: 'Raise a problem on a line, the way the app\'s Problem form does, saying how it is known.',
    input_schema: obj({
      lineId: str('The line\'s id', 80),
      words: str('What the problem is, in the floor\'s words', 1000),
      machine: str('The machine\'s name, if it is on one', 120),
      priority: { type: 'string', enum: ['low', 'high', 'critical'], description: 'How serious' },
      how: { type: 'string', enum: HOW_KNOWN_SAID, description: 'How it is known' },
      projectId: str('A project it belongs to', 80),
      owner: str('Who has it', 120),
      due: str('By when, YYYY-MM-DD', 10),
      findingId: str('The finding it acts on — its id from findings — so the outcome of its fix comes back to that finding', 80),
      reason: str('The reason of the stops it is about, as the finding names it', 120),
    }, ['lineId', 'words', 'priority', 'how']),
  },
  {
    name: 'update_problem',
    kind: 'write',
    description: 'Change a problem\'s owner, due day, priority, where it stands, or its latest word.',
    input_schema: obj({
      problemId: str('The problem\'s id', 80),
      owner: str('Who has it', 120),
      due: str('By when, YYYY-MM-DD', 10),
      priority: { type: 'string', enum: ['low', 'high', 'critical'] },
      status: { type: 'string', enum: ['todo', 'doing', 'done'], description: 'Open, under way or closed' },
      latest: str('The latest word on it', 1000),
    }, ['problemId']),
  },
  {
    name: 'start_project',
    kind: 'write',
    description: 'Start a project on one or more lines with one of the app\'s methods. If they also ask to work inside it, use work_within with the returned projectId for its own confirmation. When they name tools, or ask you to do an analysis, pass those openable catalogue ids in toolIds — they are saved on the Luna project in this same confirmation.',
    input_schema: obj({
      name: str('The project\'s name', 120),
      method: { type: 'string', enum: ['pdca', 'dmaic', 'eight-d', 'a3', 'stage-gate', 'kaizen-event', 'kata', 'toc'], description: 'The method' },
      linkToLuna: { type: 'boolean', description: 'When adding a method to the current Luna project, use its existing project identity after confirmation.' },
      program: { type: 'string', enum: ['line-recovery'], description: 'For an underperforming line or requested recovery, use line-recovery with DMAIC. Recovery starts with Loss Engine.' },
      lineIds: { type: 'array', items: { type: 'string', maxLength: 80 }, minItems: 1, maxItems: 8, description: 'The lines it is on' },
      toolIds: { type: 'array', items: { type: 'string', maxLength: 80 }, maxItems: 20, description: 'Openable catalogue tools to add, by id, key or exact label' },
    }, ['name', 'method', 'lineIds']),
  },
  {
    name: 'use_the_work',
    kind: 'write',
    description: 'One card for a piece of work already in hand. Her world is sent with every turn. Call this once with the project name, a real line that exists (line or lineId), the method, and each value that belongs on Line capacity, the charter, or a method question. Each value gives the field, the words it came from (said), and where those words are (source note, file, or page; sourceName for a file or a page). The app keeps a value only when those words are in the note, a file it holds, or a named page. It refuses takt, the bottleneck, and the cost a pack. A figure from a page is never silently the factory\'s number. A maker\'s published rated speed becomes the line\'s ideal rate only on the card labelled "the maker\'s published rate, not the factory\'s actual rate", through save_maker_rate and apply_maker_rate, never through this card. On yes it starts the project if that name is not already on the line, fills the agreed fields, and leaves the rest empty. Say what was filled, what was left empty, and the figures the tool worked out. On no, the note stays. If the line was not named, ask once. Do not start a second project of the same name on the same line. Do not add a machine from a page. Do not start a project from a briefing.',
    input_schema: obj({
      name: str('The project\'s name', 120),
      method: { type: 'string', enum: ['pdca', 'dmaic', 'eight-d', 'a3', 'stage-gate', 'kaizen-event', 'kata', 'toc'], description: 'The method' },
      lineId: str('The line\'s id, when known', 80),
      line: str('The line\'s name, when the id is not known. One of line or lineId is required.', 80),
      product: str('The product, only when those words are already in the note or a file', 120),
      fills: {
        type: 'array',
        maxItems: 30,
        description: 'Each value to write. Empty when nothing she holds fills a field.',
        items: obj({
          instrument: { type: 'string', enum: ['capacity', 'charter', 'method'], description: 'Line capacity, the charter, or a method question' },
          field: str('The station name, the charter field, or the method question', 120),
          value: str('Left unused. The app reads the figure from the words.', 500),
          how: str('Ignored. The app reads how it is known from the words.', 20),
          said: str('The words it came from, already in the note, the file, or the named page', 500),
          source: { type: 'string', enum: ['note', 'file', 'page'], description: 'Where those words already are' },
          sourceName: str('The file name, or the page title', 160),
        }, ['instrument', 'field', 'said', 'source']),
      },
    }, ['name', 'method']),
  },
  {
    name: 'save_maker_rate',
    kind: 'write',
    description: 'Keep a rated speed copied from a maker\'s page. Call it when web_search has found a published rated speed for a maker and model the person named. Pass the number verbatim, the unit on the page, the page title, its http address, and the day it was found. The app does not estimate the number. The card stores the maker\'s figure and cites the page. It does not write the line\'s ideal rate.',
    input_schema: obj({
      maker: str('The maker, as the page names them', 80),
      model: str('The model, as the page names it', 80),
      ratedSpeed: { type: 'number', exclusiveMinimum: 0, description: 'The rated speed printed on the page. Never an estimate.' },
      unit: str('The unit on the page, such as packs/min or units/hr', 40),
      conditions: str('The conditions or format the page states, when it states any', 200),
      sourceUrl: str('The page address, http or https', 400),
      pageTitle: str('The page title', 160),
      foundOn: str('The day it was found, YYYY-MM-DD', 10),
    }, ['maker', 'model', 'ratedSpeed', 'unit', 'sourceUrl', 'pageTitle', 'foundOn']),
  },
  {
    name: 'apply_maker_rate',
    kind: 'write',
    description: 'The confirm card labelled exactly "the maker\'s published rate, not the factory\'s actual rate". Call it only when the Immediate Loss Report has no rate column and the line has no packs a minute, and a stored maker record matches the line\'s machine or she has just found that published rate. On yes the app writes that packs-a-minute figure as the line\'s ideal rate, notes the source, and the report is run again with OEE performance based on the maker\'s published rate. On no, nothing is written. Never call it when the file has a rate column or Line economics already has a rate.',
    input_schema: obj({
      lineId: str('The line', 80),
      recordId: str('The stored maker record, when one is already kept', 80),
      maker: str('The maker, when there is no stored record yet', 80),
      model: str('The model, when there is no stored record yet', 80),
      ratedSpeed: { type: 'number', exclusiveMinimum: 0, description: 'The rated speed printed on the page. Never an estimate.' },
      unit: str('The unit on the page', 40),
      conditions: str('The conditions or format the page states', 200),
      sourceUrl: str('The page address, http or https', 400),
      pageTitle: str('The page title', 160),
      foundOn: str('The day it was found, YYYY-MM-DD', 10),
    }, ['lineId']),
  },
  {
    name: 'save_calculation',
    kind: 'write',
    description: 'Keep a calculator\'s figures as a record, so it shows in the app with its sentence and paper.',
    input_schema: obj({
      key: str('The calculator\'s key', 80),
      inputs: { type: 'object', additionalProperties: { type: ['number', 'string'] } },
      lineId: str('The line it is on', 80),
      projectId: str('The project it is in', 80),
      name: str('A name for it', 120),
    }, ['key', 'inputs']),
  },
  {
    name: 'remember_preference',
    kind: 'write',
    description: 'Keep something about how the person works in their How I work, so every later conversation is told it — the words they use ("I call the checkweigher the CW"), how they like to work, how they like a report, or anything they want always remembered. Use it when they say "remember …" or tell you something they would want kept; quote their own words. They see a card and decide.',
    input_schema: obj({
      text: str('What to remember, in the person\'s own words', 300),
      about: { type: 'string', enum: ['words', 'methods', 'reports', 'always'], description: 'words = the words they use; methods = how they like to work; reports = how they like a report; always = anything else (the default)' },
    }, ['text']),
  },
  {
    name: 'add_photo_to_problem',
    kind: 'write',
    description: 'Attach a photo from the conversation to a problem.',
    input_schema: obj({
      problemId: str('The problem\'s id', 80),
      photoKey: str('The photo\'s key on the device', 120),
    }, ['problemId', 'photoKey']),
  },
  // ── Conversational data (10 November, docs/CONVERSATIONAL-DATA.md): every source, asked one way; results, charts and reports ──
  {
    name: 'list_sources',
    kind: 'read',
    description: 'What there is to look at: the files this chat can use (this chat\'s uploads, and when it is in a Luna project, that project\'s library — when the person names a customer, pass client to look up their files even if archived for the signed-in owner), and a line\'s own records as tables — its stops, its program trials, its problems, each study\'s readings — each with the id to ask it by. Use it first when the person asks about figures and the source is not settled; never assume the question is about the newest file.',
    input_schema: obj({ lineId: str('The line', 80), projectId: str('The project', 80), client: str('Only this client\'s files', 120) }),
  },
  {
    name: 'resolve_source',
    kind: 'read',
    description: 'Resolve the workbook or file the person named. Pass their actual words including the customer or filename. The verified owner can use a named file or customer across chats and archived businesses without restoring the business. Ask between multiple matches and keep the returned source ID for follow-ups.',
    input_schema: obj({ words: str('What the person called it, in their words', 200) }, ['words']),
  },
  {
    name: 'name_source',
    kind: 'write',
    description: 'Name a file in the register, describe what it holds, or say what it is about (a line, a project, a client, a machine). Use the person\'s name for it; when you suggest one, set suggested true and say it is your suggestion. Describe only what source_fields showed it holds. The person sees a card and decides.',
    input_schema: obj({ sourceId: str('The file (its source id)', 80), name: str('Its name', 120), suggested: { type: 'boolean' }, description: str('What it holds', 400), lineId: str('The line it is about', 80), projectId: str('The project', 80), client: str('The client', 120), machine: str('The machine', 120) }, ['sourceId']),
  },
  {
    name: 'source_fields',
    kind: 'read',
    description: 'What a source holds — every field with its type and how many rows actually record it, what is worked out and how, and what the source cannot hold (e.g. no downtime classification, no shift recorded). Use it before answering a question whose field you have not seen, and to tell available, calculable, missing and not-recorded apart.',
    input_schema: obj({ source: str('The source id (a file\'s, or stops:/tests:/problems:/readings:/production:…)', 120), sheet: str('A workbook\'s sheet', 120) }, ['source']),
  },
  {
    name: 'describe_connection',
    kind: 'read',
    description: 'What Luna can do with a file in the register — workbooks, tables, machine manuals and other documents — and what she cannot. Use when the person asks what is possible with an attachment, or before you describe powers you do not have. Give sourceId for one file; or kind alone (workbook, table, document, manual) when nothing is registered yet.',
    input_schema: obj({
      sourceId: str('The file in the register', 80),
      kind: { type: 'string', enum: ['workbook', 'table', 'document', 'manual', 'loss_shift'] },
    }),
  },
  {
    name: 'production_gap',
    kind: 'read',
    description: 'Why a line or the business missed target — from the production data the business\'s OWN system (its MES or ERP) sent through a data connection: delivered against target by line, day and shift, the shortfalls largest first, the downtime by the system\'s own reasons, and the gap in units and in money through the app\'s cost model (the units short at the line\'s contribution a pack; the downtime\'s idle labour, kept apart) — every figure worked by the app\'s code, each missing input named. Say the figures are system data (how known: system) from the named connection, never measured and never what a person said; never mix them with reported or estimated figures. "Yesterday" is passed as its date (from = to). With no day it reads the latest day the system sent. Finer questions: query_data on source production:<line id> or production:all.',
    input_schema: obj({ lineId: str('The line; none = every line', 80), site: str('Named site for a site-level question. Never substitute all sites.', 120), customer: str('Customer owning this site', 120), from: str('First day, YYYY-MM-DD', 10), to: str('Last day, YYYY-MM-DD', 10) }),
  },
  {
    name: 'map_dataset',
    kind: 'read',
    description: 'A shift production file attached in this conversation (sigma_minutes, good_packs, minute ledger rows). Headers and the suggested column mapping — fix with confirm_mapping before run_loss_engine. Line economics status when a line is named.',
    input_schema: obj({ lossShiftId: str('The shift file read on attach', 80), lineId: str('The line', 80) }),
  },
  {
    name: 'confirm_mapping',
    kind: 'write',
    description: 'Confirm how the shift file’s columns map to Loss Engine fields — needs the person’s yes on a card. Updates the mapping on the conversation; refuses when rows still fail validation.',
    input_schema: obj({
      lossShiftId: str('The shift file', 80),
      lineId: str('The line this shift is for', 80),
      mapping: { type: 'object', additionalProperties: false, description: 'Optional overrides: sigma_minutes, good_packs, family, minutes, row_type … each the header name in the file' },
    }),
  },
  {
    name: 'run_loss_engine',
    kind: 'read',
    description: 'Run the deterministic Loss Engine on the confirmed shift file and Line economics — OEE, idle labour £, contribution £ and scrap £ kept apart. Requires mapping confirmed and Line economics complete. Every figure in narrativeFigures may be quoted in narration.',
    input_schema: obj({ lossShiftId: str('The shift file', 80), lineId: str('The line', 80) }),
  },
  {
    name: 'narrate_loss_report',
    kind: 'read',
    description: 'The immediate loss report in fixed sentences from run_loss_engine — headline, Σ, OEE, packs short, labour, contribution, scrap. Luna may paraphrase but must quote only numbers in narrativeFigures or this says string; never sum labour and contribution.',
    input_schema: obj({ lossShiftId: str('The shift file', 80) }),
  },
  {
    name: 'query_data',
    kind: 'read',
    description: 'Ask any source a question, worked by the app\'s code over every row — filters, lookups and calcs (another source by `source`, the other side brought together by its key first), up to three fields to group by, a date by day, week, month or year, measures (sum, avg, min, max, count, distinct, median, p10, p25, p75, p90, stdev — exact or refused beyond 10,000 values in a group) and figures derived from them (a rate, a share, a change). Kept as a RESULT with its id. A field the source does not hold is answered "cannot be said", with what it holds — say that plainly and what would be needed; never put a figure in its place. A value not recorded is never zero; quote the result\'s figures exactly, with what they are of. A changed question ("now just Line 2", "the other workbook", "the previous week") is a new query_data, with from naming the result it changes.',
    input_schema: obj({
      source: str('The source id', 120), sheet: str('A workbook\'s sheet', 120), title: str('What the result is, in a few words', 120),
      lookups: LOOKUPS_DATA, calcs: CALCS,
      filters: { type: 'array', maxItems: 8, items: obj({ column: str('The field, by its name', 120), op: { type: 'string', enum: ['eq', 'ne', 'in', 'gt', 'gte', 'lt', 'lte', 'between', 'contains', 'blank', 'notblank'] }, value: { type: ['string', 'number'] }, values: { type: 'array', maxItems: 50, items: { type: ['string', 'number'] } }, from: { type: ['string', 'number'], description: 'between: from (a date as YYYY-MM-DD)' }, to: { type: ['string', 'number'], description: 'between: to' } }, ['column', 'op']) },
      parts: PARTS,
      groupBy: { type: 'array', maxItems: 3, items: { type: 'string', maxLength: 120 } },
      time: obj({ column: str('A date field', 120), by: { type: 'string', enum: ['day', 'week', 'month', 'year'] } }, ['column', 'by']),
      measures: MEASURES,
      derive: DERIVE, having: HAVING, top: TOP,
      order: obj({ by: { anyOf: [{ type: 'string', enum: ['group'] }, { type: 'integer', minimum: 0, maximum: 9 }] }, desc: { type: 'boolean' } }, ['by']),
      limit: { type: 'integer', minimum: 1, maximum: 50 },
      from: str('The result this one changes', 40),
    }, ['source', 'title', 'measures']),
  },
  {
    name: 'business_summary',
    kind: 'read',
    description: 'ACROSS THE BUSINESS — for a question that spans lines, areas or sites ("which lines lost most this week?", "where are the critical problems?", "who is behind on their actions?", "how did output compare with target last week?"). Worked out in the database as the person (their access decides which lines — a team leader gets their area, a director the business), or on the device when the cloud cannot be reached; the answer says which, the scope and each figure\'s period. about: losses (stops timed by line in the period, minutes and idle labour where priced), problems (open now by site, area and priority), late (owed past its day now, by person) or output (output against target as imported — only where production records exist); none = all four. Quote its figures as it says them, with their period and source; a figure it says cannot be said is never estimated. For one line, line_state and query_data stay the way.',
    input_schema: obj({ about: { type: 'string', enum: ['losses', 'problems', 'late', 'output'] }, period: { type: 'string', enum: ['today', 'week', 'last_week', 'month', 'four_weeks'] } }, []),
  },
  {
    name: 'explain_change',
    kind: 'read',
    description: 'WHAT CHANGED, AND WHERE — the analyst\'s first move for "why is downtime up?", "what changed since last month?", "why are rejects worse this week?". A measure (sum of a number field, or a count) of any source over two periods: the total before and after, and for every field it can be broken by (named in by, else every field of words with a few values) each value\'s before, after and change, ranked by how much of the total change it carries; the field that concentrates the change most; then within its biggest mover, the next field down. Worked by the app\'s code, kept as a result (before · after · change) to chart or report. Say its findings with its figures; never explain a change you have not run this for. Two periods of different lengths are not alike — say so, or pick equal ones.',
    input_schema: obj({
      source: str('The source id', 120), sheet: str('A workbook\'s sheet', 120), title: str('What is measured ("Downtime minutes on Line 3")', 120),
      measure: obj({ op: { type: 'string', enum: ['sum', 'count'] }, column: str('The number field to add up (count may have none: rows)', 120) }, ['op']),
      date: str('The date field the periods are read on', 120),
      before: obj({ from: str('YYYY-MM-DD', 10), to: str('YYYY-MM-DD', 10), label: str('How to say it ("October", "last week")', 40) }, ['from', 'to']),
      after: obj({ from: str('YYYY-MM-DD', 10), to: str('YYYY-MM-DD', 10), label: str('How to say it', 40) }, ['from', 'to']),
      by: { type: 'array', maxItems: 6, items: { type: 'string', maxLength: 120 }, description: 'The fields to break it by — leave out to look at every field of words with a few values' },
      filters: { type: 'array', maxItems: 8, items: obj({ column: str('The field', 120), op: { type: 'string', enum: ['eq', 'ne', 'in', 'gt', 'gte', 'lt', 'lte', 'between', 'contains', 'blank', 'notblank'] }, value: { type: ['string', 'number'] }, values: { type: 'array', maxItems: 50, items: { type: ['string', 'number'] } }, from: { type: ['string', 'number'] }, to: { type: ['string', 'number'] } }, ['column', 'op']) },
      unit: str('The unit of the measure ("min", "packs")', 20),
    }, ['source', 'title', 'measure', 'date', 'before', 'after']),
  },
  {
    name: 'read_the_pattern',
    kind: 'read',
    description: 'WHERE THE LOSS SITS, across the conditions the rows actually hold. One call on the source that holds the minutes (production:…, stops:…, or a file). The app crosses line, weekday (worked from the day), shift and product, and the recorded reason. It says where the minutes sit, when that is only on one shift or one day, the cut with the higher loss and the cut with less, whether the later weeks moved, and a start or a changeover by product. Every figure is a sum of the rows. A blank is not zero. A rate is minutes in every 100 run, only where the run was recorded. A cause it does not state is not one. Leave loss and exposure unset unless the person named a different number. from and to, both YYYY-MM-DD, limit the days. Speak its findings. A finer cut after that is query_data.',
    input_schema: obj({
      source: str('The source id', 120), sheet: str('A workbook\'s sheet', 120),
      loss: str('The number field to add up — leave unset for downtime minutes, or minutes', 120),
      exposure: str('The run the loss is set against — leave unset for run minutes', 120),
      from: str('First day, YYYY-MM-DD', 10), to: str('Last day, YYYY-MM-DD', 10),
    }, ['source']),
  },
  {
    name: 'explain_variance',
    kind: 'read',
    description: 'PLAN AGAINST ACTUAL — WHERE THE VARIANCE SITS: the analyst\'s first move for "why is there a significant variance?", "why are we behind plan?", "where did we miss budget?". The plan (or budget, target, standard) and the actual may be two number columns on the same rows of one sheet, or two sheets — a plan sheet and a log of what was made — matched by the fields they share by name (or by same, when the person says "Line No is our Line"). The totals, the variance (actual − plan) and its %, and for every field it can be broken by (by, else every field of words with a few values both sides hold) each value\'s plan, actual and variance, ranked by how much of the whole variance it carries; the field that concentrates it most; then within its biggest contributor, the next field down. Worked over every row by the app\'s code, kept as a result (plan · actual · variance) to chart or report. It says WHERE the variance is, never WHY: the why comes from the other sheets (a downtime log, rejects, changeovers) asked for the same line and period with query_workbook. better: which way is good ("higher" for output, "lower" for cost or scrap) — leave it out when not plain.',
    input_schema: obj({
      source: str('The source id (a workbook)', 120), title: str('What is measured ("Packs made against plan, October")', 120),
      plan: obj({ sheet: str('The plan\'s sheet', 120), column: str('The plan\'s number field', 120), date: str('Its date field, for a period', 120) }, ['column']),
      actual: obj({ sheet: str('The actual\'s sheet (leave out if the same)', 120), column: str('The actual\'s number field', 120), date: str('Its date field, for a period', 120) }, ['column']),
      from: str('YYYY-MM-DD — leave out with to for every row', 10), to: str('YYYY-MM-DD', 10),
      by: { type: 'array', maxItems: 6, items: { type: 'string', maxLength: 120 }, description: 'The fields to break it by (the actual side\'s names) — leave out to look at every field of words with a few values both sides hold' },
      same: { type: 'array', maxItems: 8, items: obj({ plan: str('The plan sheet\'s field', 120), actual: str('The actual sheet\'s field the person said is the same', 120) }, ['plan', 'actual']) },
      filters: { type: 'array', maxItems: 8, items: obj({ column: str('The field (the actual side\'s name)', 120), op: { type: 'string', enum: ['eq', 'ne', 'in', 'gt', 'gte', 'lt', 'lte', 'between', 'contains', 'blank', 'notblank'] }, value: { type: ['string', 'number'] }, values: { type: 'array', maxItems: 50, items: { type: ['string', 'number'] } }, from: { type: ['string', 'number'] }, to: { type: ['string', 'number'] } }, ['column', 'op']) },
      unit: str('The unit ("packs", "£", "min")', 20),
      better: { type: 'string', enum: ['higher', 'lower'], description: 'Which way is good — only when plain' },
    }, ['source', 'title', 'plan', 'actual']),
  },
  {
    name: 'join_results',
    kind: 'read',
    description: 'Put two results side by side, matched by their labels — a budget sheet\'s minutes by reason against the stops the line timed, last month\'s file against this month\'s, a workbook against the app\'s own records. Each matched label with both values and the difference (second − first); the labels on one side only are named, never matched by a near spelling. When the person says two labels are the same thing ("Film change is our Reel change"), pass them as rules — never guess one. Kept as a result to chart (compare) or report.',
    input_schema: obj({
      a: str('The first result id', 40), b: str('The second result id', 40), title: str('What the comparison is', 120),
      measureA: { type: 'integer', minimum: 0, maximum: 5 }, measureB: { type: 'integer', minimum: 0, maximum: 5 },
      rules: { type: 'array', maxItems: 40, items: obj({ a: str('A label of the first', 120), b: str('The label of the second the person said is the same', 120) }, ['a', 'b']) },
    }, ['a', 'b', 'title']),
  },
  {
    name: 'refresh_report',
    kind: 'local',
    description: 'Bring a report up to date, or make a new one like an earlier one ("run last month\'s report again", "make it like the one we did for October"). Every result it rests on is asked again of the data as it is now (the same question, the same source), its charts drawn again from the new results, and every finding\'s figures checked again — words that no longer match are marked Check this; rewrite them with build_report replace from the new results, never leave old figures standing. In this conversation it becomes the report\'s next version; from an earlier conversation (fromConversation, from earlier_reports) it is a new report here. Another client\'s report is never copied.',
    input_schema: obj({ reportId: str('The report id', 40), fromConversation: str('The earlier conversation it is in', 80), title: str('The new report\'s title', 140) }, ['reportId']),
  },
  {
    name: 'resolve_report_section',
    kind: 'read',
    description: 'Which part of the conversational report the room is pointing at — a heading, “the chart”, “on the left”, or a month name like October. Uses the report on screen (sessionFocus) when reportId is omitted. Returns sectionId for patch_report.',
    input_schema: obj({ reportId: str('The report (omit when Present is on screen)', 40), sectionId: str('The section id if already known', 40), words: str('What the person said they are looking at', 200) }),
  },
  {
    name: 'patch_report',
    kind: 'local',
    description: 'In Present mode, change ONE section of the report on screen: re-ask the data with query (filters, groupBy, measures — merged with what the section already rested on), redraw its chart, bump the report version, and keep it on screen. Use words or sectionId from resolve_report_section. Figures are always from Faultline\'s code. To change how a workbook is read (stored customer facts), use read_workbook_as on a card — not here.',
    input_schema: obj({
      reportId: str('The report (omit when Present is on screen)', 40),
      sectionId: str('The section to change', 40),
      words: str('What they pointed at, if sectionId is not given', 200),
      title: str('Title for the new result', 120),
      query: { type: 'object', description: 'How to ask the data again — filters, groupBy, measures, time (merged with the section\'s question)' },
      section: REPORT_SECTION,
    }),
  },
  {
    name: 'earlier_reports',
    kind: 'read',
    description: 'The reports made before in AI Mode for this client (and this conversation), newest first, each with its id and conversation — to bring one up to date or make another like it with refresh_report.',
    input_schema: obj({ words: str('Words in its title', 120) }, []),
  },
  {
    name: 'list_artifacts',
    kind: 'read',
    description: 'The independent HTML dashboards, reports and generated files in Artifacts for the customer in hand, newest first — title, when made, key metrics. Chat is only where they were made. An archived customer\'s artifacts are never listed. Use open_artifact to open one. Never a catalogue of templates.',
    input_schema: obj({ words: str('Words in its title', 120) }, []),
  },
  {
    name: 'open_artifact',
    kind: 'local',
    description: 'Open an Artifacts file in the work pane — by artifactId from list_artifacts, or words in its title. If neither is given, opens the newest. Dashboards regenerate from data Luna already has. Never send the person hunting in a menu. Another customer\'s artifact is refused.',
    input_schema: obj({ artifactId: str('The artifact id from list_artifacts', 80), words: str('Words in its title when the id is not known', 120) }, []),
  },
  {
    name: 'work_within',
    kind: 'write',
    description: 'Ask once to work within an investigation (a project): a card; on the person\'s yes, the capture steps that write INTO that project — start_study, add_readings, time_elements, count_shift, record_check, set_capacity, place_people, add_cause, add_journey_step, answer_method, start_measurement, fill_register, write_document, draw_diagram — go in without a card for the rest of the conversation, each shown as a receipt. Offer it when the person has agreed an investigation and you are about to capture a lot into it ("shall I just fill it in as we go?"). Consequential steps (problems raised or closed, holds decided, links, replacements, anything outside the project) still ask every time. Never assume it: ask, once.',
    input_schema: obj({ projectId: str('The project — the investigation agreed', 80) }, ['projectId']),
  },
  {
    name: 'note_meaning',
    kind: 'write',
    description: 'Remember what a word, a name, a file or a way of counting means for this client — "downtime means unplanned stops only", "Celox is Line 4", "the product master holds costs and rates", "a shift is 7.5 hours here". Shown as a card; kept only on the person\'s yes, in the client\'s notebook (the line\'s client, or the subject\'s), or their own with own true when it holds wherever they work. Offer it when they explain a word or correct how you read one — once, in their words. Never note a guess of yours.',
    input_schema: obj({ term: str('The word, name or file as they say it', 80), means: str('What it means, in their words', 300), kind: { type: 'string', enum: ['word', 'name', 'source', 'rule'] }, lineId: str('A line of the client', 80), client: str('The client', 120), own: { type: 'boolean', description: 'Their own notebook — true wherever they work' } }, ['term', 'means']),
  },
  {
    name: 'findings',
    kind: 'read',
    description: 'What Faultline has already found on a line (or every line): the homework the app does on its own records before anyone asks — where the stop time went over 28 days, whether it is stopping more or less (the last week against the three before, with an exact test), what keeps coming back, and how much time is booked to a description ("operator", "other") rather than a cause. Each finding with how sure it is, the stops it rests on, its method, its money from the cost model (or the missing input named) and what it cannot say; and whether the homework is up to date. Read it FIRST when asked how a line is doing, why, or what happened.',
    input_schema: obj({ lineId: str('The line (omit for every line)', 80) }, []),
  },
  {
    name: 'outcomes',
    kind: 'read',
    description: 'Did each fix on a line work, and did it last? Every closed problem, countermeasure done and 6M proof called on the line, each checked by code: its stops in the 28 days before against the 28 after, per watched day (a day nobody timed is never a day with no stops), the exact test — Improved · No clear change · Worse since · Too early to say · Not enough timed — and, after 8 weeks, Held · Came back · Not clearly holding; or its own before → after study (measured). What was said when it was closed is kept beside it as what was said. Use it for "did that fix work?", "what worked?", "is it holding?".',
    input_schema: obj({ lineId: str('The line', 80) }, ['lineId']),
  },
  {
    name: 'history',
    kind: 'read',
    description: 'What has been found, tried and said about a line, a machine, or a machine and a reason, in time order with one summary: every version of Faultline\'s findings (an earlier one that turned out wrong is kept, marked superseded), every problem and countermeasure (raised, its journey, closed and what was said), the outcome of each fix, what people said (attributed, with how it is known), and the studies of the machine. Use it for "what have we tried?", "has this happened before?", "is it the same problem coming back?" — before recommending a fix that was already tried.',
    input_schema: obj({ lineId: str('The line', 80), machine: str('The machine', 120), reason: str('The reason of the stops', 120) }, ['lineId']),
  },
  {
    name: 'note_knowledge',
    kind: 'write',
    description: 'Keep what a person said about how the line works — an account (why something happens, or what they saw: known observed if they saw it, reported if they believe or were told) or, with about = a finding\'s id, their agreement or disagreement with it (stance). Kept attributed to them, as what they said — never as evidence, never verified, never changed afterwards. Offer it when someone explains a cause, corrects a finding or says what they saw; never note a guess of your own. A card.',
    input_schema: obj({
      lineId: str('The line', 80),
      says: str('What they said, in their words', 1000),
      known: { type: 'string', enum: ['observed', 'reported'], description: 'observed — they saw it; reported — they believe it or were told' },
      about: str('The finding it answers — its id from findings', 80),
      stance: { type: 'string', enum: ['supports', 'contradicts', 'neutral'], description: 'Whether they agree with the finding it answers' },
      machine: str('The machine it is about', 120),
      reason: str('The reason of the stops it is about', 120),
      role: str('Their role, as they gave it (engineer, shift manager…)', 60),
    }, ['lineId', 'says', 'known']),
  },
  {
    name: 'notebook',
    kind: 'read',
    description: 'What the client\'s notebook (and the person\'s own) says their words mean, with each entry\'s id. The notebook is also sent with every turn; read it when a word is unclear or to take one off.',
    input_schema: obj({ lineId: str('A line of the client', 80), client: str('The client', 120) }, []),
  },
  {
    name: 'forget_meaning',
    kind: 'write',
    description: 'Take an entry off the notebook when the person says it is wrong or no longer true — a card; struck, never deleted.',
    input_schema: obj({ entryId: str('The entry id, from notebook', 80) }, ['entryId']),
  },
  {
    name: 'keep_business',
    kind: 'write',
    description: 'Keep where this customer is, what the business is, what it makes, and the process in the order the person said — only their words. Its own card every time. A new wording of where or what strikes the earlier one and keeps it. replaceProcess true strikes the earlier steps and keeps them, then keeps the steps just said. The same words again change nothing. Never a step, a product, a place or a number they did not say. Never another customer. A process step is not a line and not a place.',
    input_schema: obj({
      client: str('The customer, when they named one', 80),
      where: str('Where it is, in their words', 80),
      what: str('What the business is, in their words', 300),
      products: { type: 'array', maxItems: 12, items: { type: 'string', maxLength: 80 }, description: 'The products they named' },
      steps: { type: 'array', maxItems: 24, items: { type: 'string', maxLength: 240 }, description: 'The process steps they said, in order' },
      product: str('The product these steps belong to, when they named it', 80),
      replaceProcess: { type: 'boolean', description: 'The process they just said replaces the one kept' },
    }, []),
  },
  {
    name: 'business_knowledge',
    kind: 'read',
    description: 'What has been confirmed of this customer: where it is, what the business is, what it makes, and the process in their order. A step that is not listed was not told. Nothing of another customer. The same record is sent with the turn when something is kept. An old factory with nothing kept says so.',
    input_schema: obj({ client: str('The customer', 80), lineId: str('A line of the customer', 80) }, []),
  },
  {
    name: 'work_out',
    kind: 'local',
    description: 'Do arithmetic through the app, never in your head — a difference, a share, a percentage, a per-week or per-shift rate, a conversion (minutes to hours). An expression of numbers with + − × ÷ and brackets, every number taken from a result, a step or what the person said (a few constants are allowed: 60, 24, 7, 52, 100, 365 …). Its answer is the app\'s, so the figure checks; a number it rests on that nothing holds is named, and the figure is marked. Write the figure as it gives it.',
    input_schema: obj({ what: str('What the figure is ("the Sealer\'s share of the loss")', 160), expression: str('The sum in numbers only ("264 / 429 * 100")', 400), unit: str('Its unit', 30), places: { type: 'integer', minimum: 0, maximum: 6 } }, ['what', 'expression']),
  },
  {
    name: 'list_documents',
    kind: 'read',
    description: 'The documents kept on a line or a machine — manuals, drawings, specifications, certificates — each with its id, pages and how many pages have no words to read. A document is attached with the + beside the box.',
    input_schema: obj({ lineId: str('The line', 60), machine: str('The machine', 80) }),
  },
  {
    name: 'find_in_document',
    kind: 'read',
    description: 'What a kept document SAYS — the passages of a manual or specification on a topic (maintenance, speed, products, limits) or on any words, each with its page. Read in the app from the document\'s own words; no figure is yours. Use it for "what is its plate speed", "how fast can it go", "what products is it made for", "what are its limits": answer only from the passages, give the page, and say so when the manual does not say.',
    input_schema: obj({ documentId: str('The document', 60), topic: { type: 'string', enum: ['maintenance', 'speed', 'products', 'limits'] }, words: str('Or the words to look for ("gearbox oil")', 120) }, ['documentId']),
  },
  {
    name: 'draft_pm_list',
    kind: 'read',
    description: 'The preventive maintenance tasks a manual states WITH AN INTERVAL — read by the app\'s rules (a sentence, a table row, an interval heading with its tasks), each with its page and the line it came from. Use it when asked for a PM list from the OEM manual. If passages state tasks the rules missed, add them with their page and the manual\'s own words. Nothing is made: show the person the list.',
    input_schema: obj({ documentId: str('The manual', 60), add: { type: 'array', maxItems: 60, description: 'Tasks a passage of the manual states that the rules missed. Each must give its page and quote the manual\'s own words — one whose words are not on that page is dropped. Never a task or an interval the manual does not state.', items: obj({ task: str('The task, in the manual\'s words', 240), every: { type: 'number', minimum: 1, description: 'The interval\'s number' }, unit: { type: 'string', enum: ['hour', 'shift', 'day', 'week'], description: 'monthly is 30 days, quarterly 91, six-monthly 182, annually 365' }, oem: str('The manual\'s own words for the interval ("every 500 operating hours")', 120), page: { type: 'integer', minimum: 1 }, quote: str('The manual\'s own words for the task, exactly as printed on that page', 400) }, ['task', 'every', 'unit', 'oem', 'page', 'quote']) } }, ['documentId']),
  },
  {
    name: 'make_pm_list',
    kind: 'write',
    description: 'Make the PM list a Planned maintenance record on the machine\'s line — a task a check, due at the manual\'s interval, saying its page. Checked again against the manual. Hours a task takes are never supplied. Only when the person asks for it to be made.',
    input_schema: obj({ documentId: str('The manual', 60), add: { type: 'array', maxItems: 60, description: 'Tasks a passage of the manual states that the rules missed. Each must give its page and quote the manual\'s own words — one whose words are not on that page is dropped. Never a task or an interval the manual does not state.', items: obj({ task: str('The task, in the manual\'s words', 240), every: { type: 'number', minimum: 1, description: 'The interval\'s number' }, unit: { type: 'string', enum: ['hour', 'shift', 'day', 'week'], description: 'monthly is 30 days, quarterly 91, six-monthly 182, annually 365' }, oem: str('The manual\'s own words for the interval ("every 500 operating hours")', 120), page: { type: 'integer', minimum: 1 }, quote: str('The manual\'s own words for the task, exactly as printed on that page', 400) }, ['task', 'every', 'unit', 'oem', 'page', 'quote']) }, leaveOut: { type: 'array', items: { type: 'string' }, maxItems: 80, description: 'Tasks the person said to leave out, by their words' }, name: str('A name for the list', 120) }, ['documentId']),
  },
  {
    name: 'list_procedures',
    kind: 'read',
    description: 'The procedures a machine\'s manual or a file attached in this chat gives as numbered steps (start-up, a reel change, a size change, clearing a jam) — each with its page; with procedure, that one\'s steps in the file\'s own words, each with its page, and the section\'s warnings. Use it when the person asks for an SOP, a work instruction or "how do you…" from that file. Only these are steps the file states. A chat upload is made a draft with make_procedure_from_source (no machine); a machine manual on a line still uses make_procedure.',
    input_schema: obj({ documentId: str('The manual', 60), procedure: str('One procedure, by its title or its number in the list', 120) }, ['documentId']),
  },
  {
    name: 'make_procedure',
    kind: 'write',
    description: 'Make one of the manual\'s procedures a document on the machine\'s line: a Standard operating procedure (as: sop — the steps with a photo each, read at the machine) or a task instruction (as: instruction — a work instruction to teach from: important steps and key points). Every step is the manual\'s own words with its page; nothing is reworded or added. A draft the person finishes. Only when the person asks for it to be made.',
    input_schema: obj({ documentId: str('The manual', 60), procedure: str('Which procedure, by its title or its number in list_procedures', 120), as: { type: 'string', enum: ['sop', 'instruction'], description: 'sop: a Standard operating procedure. instruction: a task (work) instruction' }, name: str('A name for the document', 120) }, ['documentId', 'procedure', 'as']),
  },
  {
    name: 'make_procedure_from_source',
    kind: 'local',
    description: 'Turn a file attached in this chat (or a machine manual, by its source id) into an SOP, work instruction, training pack or presentation in the conversation — no machine and no line needed. Steps are the file\'s own words with their pages; never add a step the file does not give as numbered steps. Use the last upload in this chat when they say "this", "that", "the document I just uploaded". If they did not say SOP vs work instruction vs training vs presentation, ask once. Site facts the file does not state are not invented.',
    input_schema: obj({ sourceId: str('The file in this chat, or the document id', 60), as: { type: 'string', enum: ['sop', 'instruction', 'training', 'presentation'], description: 'sop: Standard operating procedure. instruction: work instruction. training: training pack. presentation: slides' }, procedure: str('One procedure, by its title or its number in list_procedures', 120), name: str('A name for the draft', 120) }, ['sourceId', 'as']),
  },
  {
    name: 'document_look',
    kind: 'read',
    description: 'What a PDF or Word file attached in this chat IS, and the commercial facts the app can hold from its own words (buyer, supplier, reference, deadline, date, amount, VAT), each with its page. Worked by the app when the file was attached, and again on this call — no figure is yours. Use it when they ask what a tender, quotation, invoice, contract or attached document is, what it holds, or what is missing. Quote the facts as given; name every field it says is not in the file; never invent a number, a date, a party or a reference. Offer a report, a table, a graph or an SOP only if they did not name the form. Finer questions of its words: find_in_document. A write still waits for a card.',
    input_schema: obj({ sourceId: str('The file in this chat, or the document id', 60) }, ['sourceId']),
  },
  {
    name: 'make_chart',
    kind: 'local',
    description: 'Draw a chart of a result — shown in the conversation with its download (SVG and PNG). Drawn only from a result\'s figures, never from words. A busy ranking is drawn as its largest 8 categories and the rest are named. A time series is not cut. measures draws more than one: the same unit side by side, a different unit (hours and a share) as its own chart. Never one axis for different units. layout stack only when the values are parts of one whole in the same unit, none below zero. A result grouped by line is one chart per line. Use it when the person asks for a graph or chart.',
    input_schema: obj({
      resultId: str('The result to draw', 40),
      type: { type: 'string', enum: ['bar', 'column', 'line', 'pie', 'pareto'], description: 'column (default), bar (horizontal), line (over time), pie (shares), pareto (largest first with the cumulative share)' },
      title: str('Its title', 120),
      measure: { type: 'integer', minimum: 0, maximum: 5, description: 'Which measure of the result (0 = the first)' },
      measures: { type: 'array', maxItems: 6, items: { type: 'integer', minimum: 0, maximum: 5 }, description: 'Measures to draw together, by index. Same unit: side by side. Different units: one chart each.' },
      layout: { type: 'string', enum: ['group', 'stack', 'small'], description: 'group when the units match. stack only for parts of one whole in the same unit. small: one chart per measure.' },
      facet: { type: 'integer', minimum: -1, maximum: 3, description: 'Which group key is its own chart. 0 is the first. -1 keeps one chart. A line grouping is split unless this is -1.' },
      percent: { type: 'boolean', description: 'Each value as its share of the total shown' },
      exclude: { type: 'array', maxItems: 30, items: { type: 'string', maxLength: 120 }, description: 'Categories to leave out, by their label' },
      only: { type: 'array', maxItems: 30, items: { type: 'string', maxLength: 120 }, description: 'Only these categories' },
      top: { type: 'integer', minimum: 1, maximum: 50, description: 'Only the largest n' },
      target: { type: 'number', description: 'A target or baseline line, in the chart\'s own unit' },
      targetLabel: str('What the line is ("Target", "Before")', 60),
      compareResultId: str('A second result drawn beside it ("compare with the previous week")', 40),
      compareLabel: str('What the comparison is', 60),
      unit: str('The unit', 30), xLabel: str('The label along the bottom', 60), yLabel: str('The label up the side', 60),
    }, ['resultId']),
  },
  {
    name: 'refine_chart',
    kind: 'local',
    description: 'Change a chart — kept as a new version: its type, percentages, a category left out or the only ones shown, the top n, a target, a comparison, labels, or another result (after query_data for "just Line 2" or "the other workbook"). back: previous or original goes back. clear takes settings off by name (percent, exclude, only, top, target, compareResultId). "That" is the newest chart unless the person says otherwise; if unclear, ask.',
    input_schema: obj({
      chartId: str('The chart', 40), resultId: str('Another result to draw', 40), back: { type: 'string', enum: ['previous', 'original'] },
      clear: { type: 'array', maxItems: 10, items: { type: 'string', enum: ['percent', 'exclude', 'only', 'top', 'target', 'targetLabel', 'compareResultId', 'compareLabel', 'unit', 'xLabel', 'yLabel', 'measures', 'layout', 'facet'] } },
      type: { type: 'string', enum: ['bar', 'column', 'line', 'pie', 'pareto'], description: 'column (default), bar (horizontal), line (over time), pie (shares), pareto (largest first with the cumulative share)' },
      title: str('Its title', 120),
      measure: { type: 'integer', minimum: 0, maximum: 5, description: 'Which measure of the result (0 = the first)' },
      measures: { type: 'array', maxItems: 6, items: { type: 'integer', minimum: 0, maximum: 5 }, description: 'Measures to draw together, by index. Same unit: side by side. Different units: one chart each.' },
      layout: { type: 'string', enum: ['group', 'stack', 'small'], description: 'group when the units match. stack only for parts of one whole in the same unit. small: one chart per measure.' },
      facet: { type: 'integer', minimum: -1, maximum: 3, description: 'Which group key is its own chart. 0 is the first. -1 keeps one chart.' },
      percent: { type: 'boolean', description: 'Each value as its share of the total shown' },
      exclude: { type: 'array', maxItems: 30, items: { type: 'string', maxLength: 120 }, description: 'Categories to leave out, by their label' },
      only: { type: 'array', maxItems: 30, items: { type: 'string', maxLength: 120 }, description: 'Only these categories' },
      top: { type: 'integer', minimum: 1, maximum: 50, description: 'Only the largest n' },
      target: { type: 'number', description: 'A target or baseline line, in the chart\'s own unit' },
      targetLabel: str('What the line is ("Target", "Before")', 60),
      compareResultId: str('A second result drawn beside it ("compare with the previous week")', 40),
      compareLabel: str('What the comparison is', 60),
      unit: str('The unit', 30), xLabel: str('The label along the bottom', 60), yLabel: str('The label up the side', 60),
    }, ['chartId']),
  },
  {
    name: 'make_media',
    kind: 'local',
    description: 'Make a playable film. For conversation data, preserve the charts and versions shown in the selected reply, or supply the selected chartId. For a named lesson use subject, e.g. 5S, SMED or OEE. The OEE teaching example uses calculated example figures. Never substitute a lesson or example for a real chart.',
    input_schema: obj({
      subject: str('The lesson or subject', 120),
      of: { type: 'string', enum: ['this', 'chart'], description: 'this films all charts in the selected reply, chart requests one chart' },
      turnId: str('The reply whose charts should be filmed, when explicitly selected', 120),
      chartId: str('The selected chart and its version, e.g. C1@1', 120),
    }),
  },
  {
    name: 'build_report',
    kind: 'local',
    description: 'Build a report or a presentation in the conversation — all its sections in ONE call (sections) when you hold what they rest on, else section by section (op): a summary, a finding, a chart (chartId), a study picture (studyId and picture control or capability — the study page\'s own picture; do not type its limits or readings), a table (resultId), an illustrated process (kind process, text holds 2–8 known steps in order, one per line), a recommendation or text. A finding and a summary name the results they rest on (evidence); a figure written that none of them holds is marked Check this. A recommendation is a view (by luna or person), never a finding. With no reportId a new one is started (title needed); with one, op adds, replaces, removes or moves a section; form report or presentation lays the same sections out either way. Keep every section the person approved; change only what they ask. Its card downloads PDF, slides or self-contained HTML.',
    input_schema: obj({
      reportId: str('The report (none: a new one)', 40), title: str('Its title', 140), form: { type: 'string', enum: ['report', 'presentation'] },
      delivery: { type: 'string', enum: ['pack'], description: 'Use when the person asks for all formats together. Include a chart from the saved result and a finding linked to the same result.' },
      op: { type: 'string', enum: ['add', 'replace', 'remove', 'move'] }, sectionId: str('The section', 40), after: str('After which section — its id, or start', 40),
      section: REPORT_SECTION,
      sections: { type: 'array', maxItems: 8, items: { type: 'object' }, description: 'All its sections together, in order — each as section is' },
    }),
  },
  {
    name: 'outputs_state',
    kind: 'read',
    description: 'The results, charts (with their versions) and reports made in this conversation, newest first, each with its id — what "that", "the previous graph", "those figures" can point at.',
    input_schema: obj({}),
  },
  // ── The factory walk (10 November, docs/FACTORY-WALK.md): where the person is, and the photos taken on the way ──
  {
    name: 'set_position',
    kind: 'local',
    description: 'Say where the person IS on the factory floor — when they say "I\'m at line 3 now", "walking into Dispatch", "at the bagger". A line by its id (from resolve or find), a machine on it by name, or a department or area in their words (or its id). Where they are is NOT what they are talking about: it never changes the subject — the current thread stays, and the open threads whose place is here come back for you to offer (switch only if the person wants). Photos taken after it are stamped with this place. Never set it from a guess or from what a photo seems to show.',
    input_schema: obj({
      lineId: str('The line\'s id', 80),
      machine: str('A machine on that line, by name', 120),
      departmentId: str('A department\'s id', 80),
      area: str('The department or area in the person\'s words, when no id', 120),
      site: str('Its site', 120),
      said: str('What the person said, word for word', 300),
    }),
  },
  {
    name: 'walk_state',
    kind: 'read',
    description: 'The walk so far: where the person is now, the stops in order with the photos taken at each, the photos taken before any place was said, and which photos are filed to what. Use it before suggesting where a photo belongs.',
    input_schema: obj({}),
  },
  {
    name: 'file_photo',
    kind: 'write',
    description: 'File one photo from this conversation to a line, a machine on a line, a department, a problem or a project — the same photograph linked, never copied; it stays on the walk too and shows on that record\'s page. Only when the person has said what it belongs to, or confirms your suggestion; where it was taken is not what it shows, so never file from the stamp alone and never guess an uncertain relationship — ask, or leave it on the walk. Say what the photo shows only in the person\'s words. The person sees a card and decides.',
    input_schema: obj({
      photoKey: str('The photo\'s key (from the photos listed)', 120),
      to: { type: 'string', enum: ['line', 'machine', 'department', 'problem', 'project'] },
      lineId: str('The line (for line or machine)', 80),
      machine: str('The machine on that line, by its name in the app', 120),
      departmentId: str('The department', 80),
      problemId: str('The problem', 80),
      projectId: str('The project', 80),
      why: str('Why it belongs there, in the person\'s words', 300),
    }, ['photoKey', 'to']),
  },
  {
    name: 'add_department',
    kind: 'write',
    description: 'Record a department of the factory (Dispatch, Goods in, Despatch, Stores…) as a record of its own, even with no lines, machines or equipment in it yet — nothing is made under it. Use it when the person names a department the app does not hold and wants it kept. Found, never doubled, when it is already there. The person sees a card and decides.',
    input_schema: obj({
      area: str('Its name, as the floor says it', 120),
      site: str('Its site', 120),
      client: str('Its client', 120),
    }, ['area']),
  },
  // ── The customer and the visit (11 November, docs/CONSULTANT-WORKSPACE.md C6) ──
  {
    name: 'start_visit',
    kind: 'write',
    description: 'Start a visit — a day at a customer — on ONE card: the customer by name (a new one is added by its name alone, no line needed; one archived is continued; one of theirs is used), its site if said, and what the person was asked to look at as its brief, in their words. The customer becomes the client they are in and the visit the one in hand; what they capture from then is read onto it. Use it for "I\'m at a new customer today, I\'ve been asked to look at …". The person sees a card and decides.',
    input_schema: obj({
      client: str('The customer\'s name, as said', 80),
      site: str('Its site, if said', 80),
      brief: str('What the person was asked to look at, in their words', 600),
    }, ['client']),
  },
  {
    name: 'end_visit',
    kind: 'write',
    description: 'End the visit in hand — when the person is leaving the customer. Its page then lists what was captured; the visit report is made only when they ask. The person sees a card and decides.',
    input_schema: obj({}),
  },
  {
    name: 'visit_state',
    kind: 'read',
    description: 'The visit in hand (or the latest at the client the person is in) and what has been captured on it: the problems with their money, the photos, the studies, the stops timed, the Line Talks — that customer\'s records only. Use it for "what have we found today".',
    input_schema: obj({}),
  },
  {
    name: 'switch_client',
    kind: 'local',
    description: 'Switch the business the person is working in, as the app\'s top bar does — "I\'m back at Branston", "let\'s leave that business for now, I want to prepare something for Cobb Foods". Only one of their customers in use; no card; say in your reply which business they are in now. To step OUT of every business into their own, independent work ("this one is just for me", "nothing to do with a client") pass client "none" — then nothing of any business is brought in unless they name it. Never carry one business\'s figures, files or findings into another.',
    input_schema: obj({ client: str('The customer\'s name, as said — or "none" for their own, independent work', 80) }, ['client']),
  },
  // ── The customers themselves (21 November — Rowland: "Can't find archive client?") ─────────────────────────────────────
  {
    name: 'list_customers',
    kind: 'read',
    description: 'The businesses the person works for: those in use and those archived, each with its site and how many lines, and which one they are in now. Use it for "which customers do I have", "is Cobb Foods archived", and before archiving or continuing one whose name you are not sure of.',
    input_schema: obj({}),
  },
  {
    name: 'archive_customer',
    kind: 'write',
    description: 'Archive a customer \u2014 "archive Cobb Foods", "we have finished with Branston, put it away". A card: it leaves the customer menu and every list, and nothing of it is read from then on (not by the pages, not by you) \u2014 its lines, problems, projects, files and reports are kept exactly as they are and nothing is deleted; continue_customer brings it all back. Only when they ask for that customer by name \u2014 never on a hint, never as part of tidying up, never more than the one they named. It is the one thing you may put away: you archive, remove or delete nothing else.',
    input_schema: obj({ client: str('The customer\u2019s name', 80) }, ['client']),
  },
  {
    name: 'continue_customer',
    kind: 'write',
    description: 'Bring an archived customer back \u2014 "continue Cobb Foods", "we are back at Branston, un-archive it". A card: everything of it returns to every list exactly as it was, and it becomes the customer the person is in.',
    input_schema: obj({ client: str('The archived customer\u2019s name', 80) }, ['client']),
  },
  // ── The factory knowledge (docs/FACTORY-KNOWLEDGE.md F2): reads, run at once ──
  {
    name: 'factory_map',
    kind: 'read',
    description: 'The client\'s factory as the app holds it: sites, areas, lines and each line\'s machines, each machine with its kind, model and serial and how each is known (confirmed, reported, from a document, inferred, recorded, unknown). Only the client of the line or project in hand; with none, every client whose lines the person can see, each its own group.',
    input_schema: obj({
      lineId: str('The line the conversation is on', 80),
      projectId: str('The project the conversation is on', 80),
      client: str('A client by name, when no line or project is in hand', 120),
    }),
  },
  {
    name: 'resolve',
    kind: 'read',
    description: 'Turn what the person called something ("the scales", "the mixer", "Line 2", "line two", "packaging") into the lines, machines, areas or sites it could mean, from the client\'s factory map: match one (use it), several (ask which, naming them) or none (it is not known in the app — offer to add it, never assume it exists). Use before acting on any machine, line, area or process the person names.',
    input_schema: obj({
      words: str('Exactly what the person called it', 200),
      lineId: str('The line the conversation is on — narrows first', 80),
      projectId: str('The project the conversation is on — narrows first', 80),
      client: str('A client by name, when no line or project is in hand', 120),
    }, ['words']),
  },
  // ── Onboarding a factory and keeping it current (docs/FACTORY-KNOWLEDGE.md F3–F5) ──
  {
    name: 'add_to_factory_draft',
    kind: 'local',
    description: 'Note a client\'s factory as the person says it — its sites, areas, production lines and machines (each machine with its kind, model, serial and maker only when said) — into the conversation\'s factory draft, shown as Being built. The first call for a client starts the draft (give client). Ops: add (with its site, area and line names — a machine always on a line), set (a machine\'s kind, model, serial, maker), rename (to), move (to a new site, area or line), remove (from the draft only), keep or leave_out (a proposal read from a document), pick (where a value differs from what the app holds: field, take recorded or new). Only what was said, in their words, with said quoting them — never a site, line or machine they did not name. Run resolve first: a line or machine already in the app is matched, never doubled. Nothing is a record until make_record.',
    input_schema: obj({
      draftId: str('The factory draft\'s id — left out, the conversation\'s draft for the client', 80),
      client: str('The client — the business, e.g. "Customer X Foods"; needed to start a draft', 120),
      title: str('A name for the draft', 120),
      items: {
        type: 'array', minItems: 1, maxItems: 60,
        items: obj({
          op: { type: 'string', enum: ['add', 'set', 'rename', 'move', 'remove', 'keep', 'leave_out', 'pick'] },
          level: { type: 'string', enum: ['site', 'area', 'line', 'machine'] },
          name: str('Its name, exactly as said', 160),
          id: str('Its id in the draft (from draft_state), when the name is not enough', 80),
          of: str('Which one, when the name is not enough: a machine\'s line, a line\'s area, an area\'s site', 160),
          site: str('add/move: the site it is in', 160),
          area: str('add/move: the area it is in', 160),
          line: str('add/move: the line a machine is on', 160),
          to: str('rename: the new name', 160),
          kind: str('A machine: what it is, in their words (scale, bagger, metal detector…)', 120),
          model: str('A machine\'s model, as said', 120),
          serial: str('A machine\'s serial, as said', 120),
          maker: str('Who made the machine, as said', 120),
          field: { type: 'string', enum: ['kind', 'model', 'serial', 'maker', 'site', 'area'], description: 'pick: the value picked' },
          take: { type: 'string', enum: ['recorded', 'new'], description: 'pick: keep what the app holds, or take the new' },
          said: str('The person\'s words, as said', 300),
        }, ['op', 'level', 'name']),
      },
    }, ['items']),
  },
  {
    name: 'replace_machine',
    kind: 'write',
    description: 'Record that a machine on a line has been replaced by a new one — the person sees a card and confirms. The new machine gets its own record in the old one\'s place on the line, with what it is (only as said); the old record is kept with its history and says Replaced by the new. Resolve the old machine first; give the new one its own name (e.g. with its model). How it is known: reported by the person, today.',
    input_schema: obj({
      lineId: str('The line it is on (from resolve)', 80),
      machine: str('The machine replaced, by its name in the app', 160),
      name: str('The new machine\'s own name, e.g. "Bagger 2 — Ishida BX500"', 160),
      kind: str('What the new machine is, as said', 120),
      model: str('Its model, as said', 120),
      serial: str('Its serial, as said', 120),
      maker: str('Who made it, as said', 120),
      said: str('The person\'s words, as said', 300),
    }, ['lineId', 'machine', 'name']),
  },
  {
    name: 'make_record',
    kind: 'write',
    description: 'Make a draft into a real record through the app\'s own functions, once its essentials are captured — the person sees a card and confirms. On a draft already made, it updates that record with only what changed in the conversation since. On a factory draft it makes its lines (with their client, site and area) and puts its machines on them, matching what the app already holds — held while a document\'s proposal waits for the person\'s word or a difference is not picked. Never say it is saved until the result says so.',
    input_schema: obj({ projectId: str('The operational project for a document started in an earlier chat', 80), draftId: str('The draft\'s id', 80) }, ['draftId']),
  },
  // ── Understanding the app, the person's aim and where the work belongs (9 November, docs/AI-CONTEXT.md) ──────
  {
    name: 'describe_faultline',
    kind: 'read',
    description: 'What the app is now, read from the app itself: its kinds of record and how they relate (a problem is on a line and maybe a machine and a project; a tool record may be on a line, in a project, on a machine, or standalone; an area is words on its lines …), the capabilities THIS person can use here (with why when one is not open to them), the tools with what each needs and gives, and the eight methods. Use it when unsure whether the app can do something or where a record belongs — never claim a capability that is not listed as available.',
    input_schema: obj({ about: { type: 'string', enum: ['records', 'capabilities', 'tools', 'methods', 'all'], description: 'Which part; all by default' }, name: str('Only the ones whose name has these words', 80) }),
  },
  {
    name: 'plan_work',
    kind: 'read',
    description: 'When the person says what they want to do ("I want to carry out an observation analysis", "analyse the changeover on the packer", "a downtime analysis"): the kind of work it is, the tools that do it, what the conversation already knows (line, machine, project, standalone or talk), what already exists (records of those tools on the line, the line\'s projects, drafts in hand, open problems that sound the same), and the ONE question to ask next — or none. Ask only that question, in your own words; never a list.',
    input_schema: obj({ words: str('What they want to do, in their words', 300), lineId: str('The line, when known', 80), projectId: str('The project, when known', 80), machine: str('The machine, when known', 120) }, ['words']),
  },
  {
    name: 'resolve_record',
    kind: 'read',
    description: 'Work out which record the person means — an area ("the packing hall"), a line, a machine, a project ("the Line 4 improvement project", "the existing project"), a problem, or a tool record / investigation ("the changeover study", "the investigation we did yesterday") — from this conversation\'s own subjects first ("that line", "the previous investigation"), then by name, only within the client in hand. Returns one (use it), several (ask which, naming them) or none (say it is not known — never guess, never make a second one).',
    input_schema: obj({ words: str('Their words, exactly', 200), kind: { type: 'string', enum: ['area', 'line', 'machine', 'project', 'problem', 'study'], description: 'The kind of record, when they said it' }, lineId: str('The line in hand', 80), projectId: str('The project in hand', 80) }, ['words']),
  },
  {
    name: 'update_context',
    kind: 'local',
    description: 'Keep the current subject\'s context as the conversation settles it: what the person is trying to do (objective); whether it is just talk (learning, a what-if, a test — nothing to keep), standalone work (kept on its line, in no project — they said so, so do not ask again) or in a project; the line, project or machine — a CORRECTION ("no, Line 3", "not that project") moves the drafts not yet made with it; the record the work is in; a decision, an assumption, or a question still open and later its answer. Only what was said or settled — never a guess.',
    input_schema: obj({
      objective: str('What they are trying to do, in their words', 300),
      mode: { type: 'string', enum: ['talk', 'standalone', 'project'], description: 'talk = nothing to keep; standalone = in no project; project = in the project given' },
      lineId: str('The line (from resolve or resolve_record)', 80), projectId: str('The project (from resolve_record)', 80), machine: str('The machine, by its name on the line', 120),
      studyId: str('The tool record the work is in', 80), problemId: str('The problem it is about', 80),
      decision: str('A decision made', 300), assumption: str('An assumption being made', 300), question: str('A question still open', 300),
      answered: obj({ question: str('The question', 300), answer: str('Its answer', 300) }, ['question', 'answer']),
    }),
  },
  {
    name: 'link_to_project',
    kind: 'write',
    description: 'Put an existing tool record or problem into a project — the person sees a card and confirms. Only a project on the same line; a record is in one project at a time (moving it out of another is said on the card). Use when they ask to connect work to a project, after resolve_record has found both.',
    input_schema: obj({ projectId: str('The project', 80), studyId: str('The tool record', 80), problemId: str('The problem', 80) }, ['projectId']),
  },

  // ── Operating the application through the tool connectors (10 November, docs/AI-OPERATING.md) ──────────────────
  {
    name: 'method_knowledge',
    kind: 'read',
    description: 'Read what the knowledge library says about a manufacturing method — purpose, assumptions and limits, when not to use it, food and FMCG context, and how Faultline uses it. Give a method id (e.g. foodsafety.haccp, spc.capability-measured), a discipline (spc, lean, foodsafety…), or keywords. Returns record text only — never work a figure here; always pair with query_data, work_out, run_calculator or a tool read for their numbers.',
    input_schema: obj({
      view: { type: 'string', enum: ['application'], description: 'Use application for required inputs, procedure and interpretation.' },
      id: str('Method id, e.g. foodsafety.haccp', 80),
      discipline: str('Discipline id, e.g. spc or lean', 40),
      query: str('Keywords to match name, aliases and sections', 200),
    }),
  },
  {
    name: 'tool_guide',
    kind: 'read',
    description: 'Every tool the app has and what you can do with each through its connector: describe (what it is for, needs, gives), fill (a draft, a diagram said aloud, or readings), capture (a live measurement — the events it takes), read (its records’ own findings and data), report (its own paper). Also the six kinds of work, said apart: report · fill · measure · calculate · analyse · investigate. Filter by key, by the kind of work, or by the person’s words. Use it to pick HOW to do what the person wants before you act.',
    input_schema: obj({
      key: str('One tool’s key', 60),
      words: str('The person’s words for the work', 200),
      intent: { type: 'string', enum: ['report', 'fill', 'measure', 'calculate', 'analyse', 'investigate'], description: 'Only the tools for this kind of work' },
    }),
  },
  {
    name: 'read_record',
    kind: 'read',
    description: 'One record (a study, a log, a calculation, a document, a map) read as its own tool reads it: its sentence (the tool’s own finding, every figure the tool’s), where it sits, its readings (up to 150, as recorded) and notes, and how its paper is made. Use before saying anything about what a record found, or to analyse its data.',
    input_schema: obj({ studyId: str('The record’s id (from tool_records or resolve_record)', 80) }, ['studyId']),
  },
  {
    name: 'run_analysis',
    kind: 'read',
    description: 'The Analysis tool’s own statistics, run in code on figures the person gave, on a record’s readings (studyId), or on a kept result’s groups (resultId with x and y as measure positions — relate only; pairs read by code, never typed). Answered in its own sentence with its checks and what it does not claim. question: sure (how sure is the mean — values), change (did it change — before and after), paired (do two ways agree — first and second in the same order, within = the difference that does not matter), groups (do groups differ — two to eight named groups), relate (does y move with x — pairs or resultId). Never work a statistic out yourself; quote this.',
    input_schema: obj({
      question: { type: 'string', enum: ['sure', 'change', 'paired', 'groups', 'relate'] },
      name: str('What is measured, e.g. "Fill weight"', 120),
      unit: str('Its unit, e.g. "g"', 20),
      confidence: { type: 'number', enum: [0.9, 0.95, 0.99] },
      better: { type: 'string', enum: ['lower', 'higher', 'either'] },
      values: { type: 'array', maxItems: 2000, items: { type: 'number' }, description: 'sure: the readings as given' },
      before: { type: 'array', maxItems: 2000, items: { type: 'number' } },
      after: { type: 'array', maxItems: 2000, items: { type: 'number' } },
      first: { type: 'array', maxItems: 2000, items: { type: 'number' } },
      second: { type: 'array', maxItems: 2000, items: { type: 'number' } },
      within: { type: 'number', minimum: 0 },
      groups: { type: 'array', minItems: 2, maxItems: 8, items: obj({ name: str('The group', 60), values: { type: 'array', maxItems: 2000, items: { type: 'number' } } }, ['name', 'values']) },
      pairs: { type: 'array', maxItems: 2000, items: obj({ x: { type: 'number' }, y: { type: 'number' } }, ['x', 'y']) },
      driver: str('What x is, e.g. "Line speed"', 60),
      studyId: str('A record whose readings are analysed', 80),
      resultId: str('A kept result — relate only, with x and y', 40),
      x: { type: 'integer', minimum: 0, maximum: 9, description: 'Position of x among the result’s measures (0 = first)' },
      y: { type: 'integer', minimum: 0, maximum: 9, description: 'Position of y among the result’s measures' },
    }, ['question', 'name']),
  },
  {
    name: 'show_work',
    kind: 'local',
    description: 'Open the real page of a record, a line, a project or any page of the app in the work pane beside the conversation, so the person sees the actual study, not a summary. Use it whenever you start, fill or read something they should watch.',
    input_schema: obj({ studyId: str('A record', 80), lineId: str('A line', 80), projectId: str('A project', 80), href: str('A page of the app, starting "/"', 300) }),
  },
  {
    name: 'make_report',
    kind: 'local',
    description: 'Make a report with the app’s own report code from the real records — opened beside the conversation, made on arrival and kept under its Report ▾ › Saved copies. what: record (one tool’s own paper — studyId), project (the project report: every tool used in it, each in its own words, attention, who owes what), client (the project’s client report), six-m (a 6M project’s report), line (the line report: the newest record of every tool on the line), line-package (the line’s full package: every tool’s paper behind a cover and contents), area (an area’s report — area, site), story (the Story’s newest chapter). Never write a report’s figures yourself.',
    input_schema: obj({
      what: { type: 'string', enum: ['record', 'project', 'client', 'six-m', 'line', 'line-package', 'area', 'story'] },
      studyId: str('The record', 80), projectId: str('The project', 80), lineId: str('The line', 80), site: str('The site', 120), area: str('The area', 120),
    }, ['what']),
  },
  {
    name: 'write_document',
    kind: 'write',
    description: 'Keep a document written from the conversation (a line-walk report, a summary for a manager or client, an engineering report, a punch list) — Line Talk’s own document, kept as a Line Talk record with its page (to edit) and its PDF. The person sees a card and confirms. Built as every report in the app: status first (ok · watch · problem with one line), then "What is not as it should be", "What we are doing about it" (who, by when — only as said), "Where we are"; each point with its basis (observed · record · interpretation) and state. Every figure only as said or as a capability gave it — never calculated. Photos only by their labels (P1, P2) from this conversation.',
    input_schema: obj({
      document: {
        ...obj({
          title: str('The title — what it is about, the line, the day', 200),
          kind: { type: 'string', enum: ['line-walk', 'summary', 'engineering', 'punch-list', 'other'] },
          status: obj({ state: { type: 'string', enum: ['ok', 'watch', 'problem'] }, line: str('At most twelve words', 200) }, ['state', 'line']),
          sections: { type: 'array', minItems: 1, maxItems: 40, items: { type: 'object', description: '{ heading, icon (one emoji), text, points: [{ text, basis: observed | record | interpretation, state: "" | ok | watch | problem | action, owner, due }], photos: [{ photo: "P1", caption }] }' } },
        }, ['title', 'kind', 'sections']),
        description: 'The document: its title, kind, status and sections',
      },
      lineId: str('The line it is about', 80),
      projectId: str('The project it belongs to', 80),
    }, ['document']),
  },
  {
    name: 'draw_diagram',
    kind: 'write',
    description: 'Make (or update, with studyId) a diagram the person has said aloud as its tool’s own record — the person sees a card and confirms; then the tool works out every figure and its page is shown. set flow: a process flow chart — capture { title, steps: [{ what, kind: operation | transport | inspection | delay | storage, time, timeUnit: seconds | minutes | hours | "", dist, distUnit: metres | feet | yards | kilometres | "" }] } (only a transport has a distance). set spag: a spaghetti diagram — capture { title, walkers: [{ label (a role, never a name), steps: [{ place, dist, distUnit }] }] } (the first place has no distance). set vs: a value stream — capture { title, supplier, customer, demandPerDay, steps: [{ name, kind: operation | move | check | wait | store, who: [roles], where, cycle, cycleUnit, wait, waitUnit, value: adds | needed | waste | "" (only if the person classed it), batch }] }. Every time and distance only as said, with its unit as said (null when not said) — the app converts; never add, convert or estimate.',
    input_schema: obj({
      set: { type: 'string', enum: ['flow', 'spag', 'vs'] },
      capture: { type: 'object', description: 'The diagram as said — its shape is given above for each set' },
      lineId: str('The line', 80), projectId: str('The project', 80), studyId: str('A diagram already made, to update', 80),
    }, ['set', 'capture']),
  },
  {
    name: 'add_readings',
    kind: 'write',
    description: 'Add readings the person has said or measured to a capability study, a control chart or an analysis — each exactly as said (values as numbers; for a pass-or-fail study, ok as true for good, false for failed; or readings, each with its own boxes — made and rejected for a run, arm for a before / after or a group, with for a pair, xs for drivers, group for an X̄ subgroup); arm for a before / after analysis. The person sees a card and confirms; the tool then works out what they mean, and its page is shown.',
    input_schema: obj({
      studyId: str('The record', 80),
      values: { type: 'array', maxItems: 500, items: { type: 'number' } },
      ok: { type: 'array', maxItems: 500, items: { type: 'boolean' } },
      arm: str('before / after, for an analysis', 40),
      note: str('A note on the first reading', 300),
      readings: { type: 'array', maxItems: 500, description: 'Each reading as its boxes: value; ok (pass or fail); made and rejected (a run); inspected and faults; arm (before/after, or a group’s name); with (a paired second way); xs (drivers); group (an X̄ subgroup); product; head (a weigher’s); note', items: obj({
        value: { type: 'number' }, ok: { type: 'boolean' }, made: { type: 'number' }, rejected: { type: 'number' }, inspected: { type: 'number' }, faults: { type: 'number' },
        arm: str('before / after, or a group', 60), with: { type: 'number' }, xs: { type: 'array', maxItems: 5, items: { type: 'number' } }, group: { type: 'number' }, product: str('The product', 120), head: { type: 'number' }, note: str('A note', 300),
      }) },
    }, ['studyId']),
  },
  {
    name: 'start_measurement',
    kind: 'write',
    description: 'Start a LIVE measurement with a tool’s own capture — the person confirms ONCE; from then on capture_event records each event as it is said, with no card, until end_measurement. tool stops: Stops timed on a line (lineId) — stopped (machine, reason), running, count. tool reliability: a machine watched (studyId to carry on, or machine and the things counted, e.g. ["stop", "failure"]) — event (count, reason), running, pause, resume. tool sampling: work sampling (studyId, or who and activities) — moment (people: [{ who, activity }]). tool changeover: SMED timed (studyId, or from / to products) — begin (the last good piece), element (the element just finished, by name; who; side), finish (the first good piece). tool workstops: stops across workstations (studyId, or workstations by name) — stopped (workstation), running (workstation). tool balance: an operation timed on the Line balance’s stopwatch (studyId, or lineId and product) — start (who, name), lap, next (name, who if it changes), interrupted, stop. tool valuestream: the value stream walked with the map’s stopwatch (studyId, or lineId) — begin; step (name; who, where, kind operation · move · check, value adds · needed · waste ONLY when said — never judge it); finish (name of the last step). The tool’s page is shown beside the conversation and fills as events are captured.',
    input_schema: obj({
      tool: { type: 'string', enum: ['stops', 'reliability', 'sampling', 'changeover', 'workstops', 'balance', 'valuestream'] },
      lineId: str('The line', 80), studyId: str('A record of that tool to carry on', 80), machine: str('The machine', 120), name: str('A name for it', 120),
      counts: { type: 'array', maxItems: 6, items: { type: 'string', maxLength: 60 } },
      who: { type: 'array', maxItems: 12, items: { type: 'string', maxLength: 60 } },
      activities: { type: 'array', maxItems: 10, items: { type: 'string', maxLength: 60 } },
      from: str('Changed from (product)', 120), to: str('Changed to (product)', 120),
      workstations: { type: 'array', maxItems: 30, items: { type: 'string', maxLength: 80 } },
      product: str('The product whose work is timed (balance)', 120),
    }, ['tool']),
  },
  {
    name: 'capture_event',
    kind: 'local',
    description: 'Record one event of the running measurement, as the tool’s own capture screen records a tap — stamped at the moment the person said it. Only the events start_measurement listed for its tool, with what each needs, only what was said (a reason, a machine, a name in their words). If something needed was not said, ask — never guess.',
    input_schema: obj({
      event: str('The event, e.g. "stopped", "running", "element", "moment"', 40),
      machine: str('The machine', 120), reason: str('Why, in their words', 160), count: str('What was counted, e.g. "stop"', 60),
      who: str('Who', 60), activity: str('What they were doing', 60),
      people: { type: 'array', maxItems: 12, items: obj({ who: str('Who', 60), activity: str('What they were doing', 60) }, ['who', 'activity']) },
      name: str('The element just finished, in their words', 160), side: { type: 'string', enum: ['internal', 'external'] },
      workstation: str('The workstation, by name or number', 80), note: str('A note', 300),
      where: str('Where the step is done (valuestream)', 120), kind: { type: 'string', enum: ['operation', 'move', 'check'] }, value: { type: 'string', enum: ['adds', 'needed', 'waste'], description: 'VA (adds) · NE (needed) · NV (waste), only when said' },
    }, ['event']),
  },
  {
    name: 'undo_capture',
    kind: 'local',
    description: 'Take back the last captured event of the running measurement (or one by eventId) the way the tool’s own Undo does — struck, or its time taken off — when the person says "undo that", "scrap that", "that didn’t happen".',
    input_schema: obj({ eventId: str('An event from measurement_state; the last when left out', 80) }),
  },
  {
    name: 'correct_capture',
    kind: 'local',
    description: 'Put a captured event right — "that was the filler, not the wrapper", "it was a film break" — taken back and written again as said, at the moment it first happened. as: the event with the right values (only what changes is needed).',
    input_schema: obj({
      eventId: str('The event; the last when left out', 80),
      as: obj({
        event: str('The event', 40), machine: str('The machine', 120), reason: str('Why', 160), count: str('What was counted', 60), who: str('Who', 60), activity: str('What they were doing', 60),
        name: str('The element', 160), side: { type: 'string', enum: ['internal', 'external'] }, workstation: str('The workstation', 80), note: str('A note', 300),
        where: str('Where', 120), kind: { type: 'string', enum: ['operation', 'move', 'check'] }, value: { type: 'string', enum: ['adds', 'needed', 'waste'] },
      }, ['event']),
    }, ['as']),
  },
  {
    name: 'end_measurement',
    kind: 'local',
    description: 'End the running measurement — its clock stopped — and say what it captured and what the tool now says. Use when the person says they are done, "stop measuring", "that’s the end of the changeover".',
    input_schema: obj({}),
  },
  {
    name: 'measurement_state',
    kind: 'read',
    description: 'The measurement of this conversation — running or ended, every event captured with its time (struck ones said so), and the events its tool takes. Use for "what have you got so far", "read me back the stops", and before undoing one that is not the last.',
    input_schema: obj({}),
  },
  {
    name: 'plan_investigation',
    kind: 'read',
    description: 'When the person wants to investigate a problem with several tools: a method (theirs, the project’s, or one that fits) with its sections in order, the tools of each section, how each is used (fill · measure · analyse · calculate · report) and what already exists on the line or in the project — ending in the project report that brings every finding together. When they asked you to do this analysis, offer start_project with these tools in toolIds in the same turn. The card is the yes. Ask only if the line or the method is still unknown.',
    input_schema: obj({
      words: str('What is being investigated, in their words', 300),
      method: { type: 'string', enum: ['pdca', 'dmaic', 'eight-d', 'a3', 'stage-gate', 'kaizen-event', 'kata', 'toc'] },
      lineId: str('The line', 80), projectId: str('The project', 80),
    }, ['words']),
  },

  // ── Filling every tool from the conversation (10 November, docs/AI-OPERATING.md §2) ───────────────────────────────
  {
    name: 'start_study',
    kind: 'write',
    description: 'Start a new record of a tool, as its own New makes it, and show its page: capability (setup: kind limits | packers | ticks | rejects | faults | rate; unit, nominal, lower, upper, count, allowFail, maxShare — only limits that were agreed), chart (setup: measures, kind xmr | xbar | precontrol, unit, target, lower, upper, subgroup), analysis (setup: question sure | change | paired | groups | relate, measures, unit, groups (names), driver), losses (the shift just run on the line), holds (a register of product on hold; setup: authority, carryPct), register (key: criticality | impact-effort | pugh | fmea | control-plan | fault-tree | skills | readiness | hygienic-design | rsm — its rows start empty), board (maintenance measures), balance (a product’s Line balance — product), capacity (a product’s Line capacity — product; setup.targetPerMin), standard (a product’s line standard — its board of who stands where). The person confirms once; after that, filling it needs no card.',
    input_schema: obj({
      tool: { type: 'string', enum: ['capability', 'chart', 'analysis', 'losses', 'holds', 'register', 'board', 'balance', 'capacity', 'standard'] },
      lineId: str('The line', 80), projectId: str('The project', 80), name: str('Its name', 120), machine: str('The machine', 120), product: str('The product', 120), key: str('A register’s key', 60),
      setup: { type: 'object', description: 'Its setup, as given above for the tool' },
    }, ['tool']),
  },
  {
    name: 'count_shift',
    kind: 'write',
    description: 'Put what was counted on a loss count (studyId): made (good packs out), rejects, plannedMin with plannedWhy (only when the planned minutes differ, with why), ratePerMin (typed). The loss count works out the losses from the line’s stops.',
    input_schema: obj({ studyId: str('The loss count', 80), made: { type: 'number', minimum: 0 }, rejects: { type: 'number', minimum: 0 }, plannedMin: { type: 'number', minimum: 0 }, plannedWhy: str('Why the planned minutes differ', 300), ratePerMin: { type: 'number', minimum: 0 } }, ['studyId']),
  },
  {
    name: 'fill_register',
    kind: 'write',
    description: 'Put rows into a scored register (studyId), or change a row named again: criticality (production, safety, quality, repair, likelihood 1–5; ccp, standby), impact and effort (impact, effort 1–5; worthGbp, hours, spendGbp), Pugh (criteria with weight; datum; each option’s scores by criterion NAME −1 · 0 · +1; cost), skills matrix (criteria = tasks with need; each person’s scores by task NAME 0–4; shift; settings.target), readiness / hygienic design (group, source, evidence, owner, due YYYY-MM-DD, status, note, severity, stopper), FMEA (fmea: step, effect, cause, prevention, detection, s, o, d 1–10, action, owner, due, done, reason, evidence, after, ap, cost, haccp), control plan (plan: step, spec, method, sample, n, everyMin, minutes, owner, record, reaction, kind product | process, event, haccp), fault tree (tree: under (the gate’s name), gate AND | OR, p 0–1, sameAs), response surface (run: response, by the run’s name). settings: rate, target, dayCost, speed, packCost, shiftMin, costToDate, margin, carryPct, eventCost; the maintenance board’s reactiveHours. Every value as said.',
    input_schema: obj({
      studyId: str('The register', 80),
      rows: { type: 'array', maxItems: 60, items: { type: 'object', description: 'name and its boxes, as above' } },
      criteria: { type: 'array', maxItems: 30, items: obj({ name: str('The criterion or task', 120), weight: { type: 'number', minimum: 1, maximum: 5 }, need: { type: 'number', minimum: 0 } }, ['name']) },
      datum: str('What the options are set against', 120), period: str('A fault tree’s period, e.g. "a year"', 60),
      settings: { type: 'object', description: 'Named figures, as above', additionalProperties: { type: 'number' } },
    }, ['studyId']),
  },
  {
    name: 'raise_hold',
    kind: 'write',
    description: 'Put product on hold on a line’s register of product on hold (studyId): product, qty and unit (packs, cases, trays, pallets, kg), reason; lot, where, owner (who decides), decideBy (YYYY-MM-DD), costEach (£ a unit to this point), lifeDays. Numbered as the register numbers it.',
    input_schema: obj({ studyId: str('The register', 80), product: str('The product', 160), qty: { type: 'number', exclusiveMinimum: 0 }, unit: { type: 'string', enum: ['packs', 'cases', 'trays', 'pallets', 'kg'] }, reason: str('Why it is held', 400),
      lot: str('The lot', 80), where: str('Where it is', 120), owner: str('Who decides', 80), decideBy: str('By when, YYYY-MM-DD', 10), costEach: { type: 'number', minimum: 0 }, lifeDays: { type: 'number', minimum: 0 } }, ['studyId', 'product', 'qty', 'unit', 'reason']),
  },
  {
    name: 'decide_hold',
    kind: 'write',
    description: 'Decide a hold’s fate (hold: H-001 or its product): release (with grounds — what shows it is safe), concession, rework, regrade, destroy — all of what is still held, or qty of it; extra (£ in all for the price lost, the rework or the disposal).',
    input_schema: obj({ studyId: str('The register', 80), hold: str('The hold', 120), disposition: { type: 'string', enum: ['release', 'concession', 'rework', 'regrade', 'destroy'] }, qty: { type: 'number', exclusiveMinimum: 0 }, grounds: str('The grounds', 400), extra: { type: 'number', minimum: 0 } }, ['studyId', 'hold', 'disposition']),
  },
  {
    name: 'record_check',
    kind: 'write',
    description: 'Record a check of a check log done (studyId, the check by its name): pass, a value (its reading) or a count — judged by the check’s own limit, a reading outside it recorded as a failure — or fail; a failure raises its problem on the register as the round does (made: the packs since the last good check, when said). On a food line this is metal detection test pieces, allergen verification swabs, CCP monitors, label checks — not your certification of them. A scored audit is done on its page.',
    input_schema: obj({ studyId: str('The log', 80), check: str('The check, by its name', 160), outcome: { type: 'string', enum: ['pass', 'fail', 'value', 'count'] }, value: { type: 'number' }, count: { type: 'number', minimum: 0 }, note: str('A note', 400), made: { type: 'number', minimum: 0 } }, ['studyId', 'check', 'outcome']),
  },
  {
    name: 'time_elements',
    kind: 'write',
    description: 'Put the people’s work on a Line balance (studyId): each element — who (a role, never a name), what it is, and its time: laps as timed (seconds) or sec typed; kind work | walk | wait. An element named again gets its laps added. taktSec when agreed by hand. The Line balance works out each person’s load against the takt.',
    input_schema: obj({ studyId: str('The Line balance', 80), taktSec: { type: 'number', exclusiveMinimum: 0 },
      elements: { type: 'array', maxItems: 60, items: obj({ who: str('Who', 60), name: str('The element', 160), sec: { type: 'number', exclusiveMinimum: 0 }, laps: { type: 'array', maxItems: 100, items: { type: 'number', exclusiveMinimum: 0 } }, kind: { type: 'string', enum: ['work', 'walk', 'wait'] } }, ['who', 'name']) } }, ['studyId']),
  },
  {
    name: 'set_capacity',
    kind: 'write',
    description: 'Set a product’s Line capacity (standardId, from start_study): the target a minute, and its stations in flow order — each name, kind machine | people, unit (what it counts in), contains (how many of the station before make one of this one’s), and its speed as said: rate with ratePer sec | min | hour, or cycleSec with perCycle. A station named again is changed. Line capacity works out the bottleneck and what the line can make.',
    input_schema: obj({ standardId: str('The product’s Line capacity', 80), targetPerMin: { type: 'number', minimum: 0 },
      stations: { type: 'array', maxItems: 40, items: obj({ name: str('The station', 80), kind: { type: 'string', enum: ['machine', 'people'] }, unit: str('Its unit', 40), contains: { type: 'number', exclusiveMinimum: 0 }, rate: { type: 'number', minimum: 0 }, ratePer: { type: 'string', enum: ['sec', 'min', 'hour'] }, cycleSec: { type: 'number', exclusiveMinimum: 0 }, perCycle: { type: 'number', exclusiveMinimum: 0 } }, ['name']) } }, ['standardId']),
  },
  {
    name: 'fishbone_state',
    kind: 'read',
    description: 'The 6M problems on a line (or a project on it) with their causes on the six bones — each cause’s words, bone, how it is known, where it stands (suspected · confirmed · ruled out) and what its check found. Gives each problem’s caseId for add_cause.',
    input_schema: obj({ lineId: str('The line', 80), projectId: str('The project', 80) }),
  },
  {
    name: 'add_cause',
    kind: 'write',
    description: 'Put a cause on a 6M problem’s fishbone (caseId): its bone m (people · machine · method · material · measurement · environment), its words, how it is known (measured · counted · observed · reported), likely and explains (the team’s rating), the check that would confirm it (what, who, by) — suspected until checked. Or change a cause named (cause): its status (confirmed only with what its check found, or ruled_out), its rating, its check.',
    input_schema: obj({ caseId: str('The 6M problem', 80), cause: str('An existing cause, by its words', 200), m: { type: 'string', enum: ['people', 'machine', 'method', 'material', 'measurement', 'environment'] }, text: str('The cause, as said', 400),
      grade: { type: 'string', enum: ['measured', 'counted', 'observed', 'reported'] }, status: { type: 'string', enum: ['suspected', 'confirmed', 'ruled_out'] }, likely: { type: 'string', enum: ['unlikely', 'possible', 'likely'] }, explains: { type: 'string', enum: ['little', 'some', 'most'] },
      found: str('What the check found', 400), check: obj({ what: str('What would confirm it', 300), who: str('Who checks', 80), by: str('By when, YYYY-MM-DD', 10) }) }, ['caseId']),
  },
  {
    name: 'add_journey_step',
    kind: 'write',
    description: 'Add a step to a problem’s journey of improvement (problemId): what was done, and what came of it — as on the problem’s own page.',
    input_schema: obj({ problemId: str('The problem', 80), did: str('What was done', 400), result: str('What came of it', 400) }, ['problemId', 'did']),
  },
  {
    name: 'place_people',
    kind: 'write',
    description: 'Put the people on a product’s line standard (standardId): each by their label (a role or number, never a name), what they do (task), labels (Overburdened, Product issue, Extra labour or the person’s own), bottleneck. New people go in a row on the board for the person to drag to where they stand; one named again is changed.',
    input_schema: obj({ standardId: str('The line standard', 80), people: { type: 'array', minItems: 1, maxItems: 30, items: obj({ label: str('Op 1, the team leader', 40), task: str('What they do', 200), labels: { type: 'array', maxItems: 6, items: { type: 'string', maxLength: 24 } }, bottleneck: { type: 'boolean' } }, ['label']) } }, ['standardId', 'people']),
  },
  {
    name: 'answer_method',
    kind: 'write',
    description: 'Write the answers to a project’s method questions — its method sheet, section by section (DMAIC’s phases, PDCA’s plan, an 8D’s disciplines, an A3’s blocks …), each by its question id or words, the answer as the person said or agreed it. project_state names the method; the questions are on the project’s page. NOT for a charter, an 8D report, a SIPOC or any other document: each is a record of its own, made with start_draft (kind doc) → fill_draft → make_record. A charter’s sponsor, lead, target, date, unit, baseline, scope in and out and team are never written here — the call is refused and says where the charter is (or asks which, when the project has two).',
    input_schema: obj({ projectId: str('The project', 80), answers: { type: 'array', minItems: 1, maxItems: 30, items: obj({ field: str('The question — its id or its words', 120), text: str('The answer, as said', 4000) }, ['field', 'text']) } }, ['projectId', 'answers']),
  },
  // ── The task-led application (10 November, docs/AI-TASK.md) ──────────────────────────────────────────────────────────
  {
    name: 'understand_task',
    kind: 'read',
    description: 'When the person says what they are doing, what they have seen, what they want to investigate or achieve — "I think we\u2019re losing too much production time on this line", "rejects are up on the sealer" — read the task on its line: what the app already holds that bears on it (each tool\u2019s own finding, the stops of the last four weeks, the open problems and what they cost, the 6M work), what is old and what is missing, and the ONE next step with why, in the order the method takes it. Recommend that step in a sentence; never offer a menu of tools. Run it before choosing any tool for a task.',
    input_schema: obj({ words: str('What they are doing or want, in their words', 400), lineId: str('The line, when known', 80), machine: str('The machine, when said', 120) }, ['words']),
  },
  {
    name: 'keep_task',
    kind: 'local',
    description: 'Keep the task on the current subject once the person agrees to work on it: goal (their words), lineId, task (the kind understand_task named), steps (the tools in order, by key — understand_task\u2019s route when left out). Its progress is then read from the records as they are made; parking the subject parks the task.',
    input_schema: obj({ goal: str('The task, in their words', 300), lineId: str('The line', 80), task: str('The kind of task, from understand_task', 40), steps: { type: 'array', maxItems: 8, items: { type: 'string', maxLength: 40 } } }, ['goal']),
  },
  {
    name: 'task_state',
    kind: 'read',
    description: 'Where the kept task stands, read from the real records: each step known \u00b7 old \u00b7 not done, what each found in its tool\u2019s own words, which were done since the task began, and the next step. Use when they ask where they are, after a step is done, and when they come back to the task.',
    input_schema: obj({}),
  },
  // ── A job taken and finished (21 November, docs/LUNA-AGENT.md) ────────────────────────────────────────────────────────
  {
    name: 'plan_job',
    kind: 'local',
    description: 'Take a JOB — a piece of work the person hands you rather than a question ("find out why and put it in a report", "get me ready for Monday\u2019s meeting", "go through what is late and chase it"). goal: the job in their words. steps: YOUR plan of it, two to eight steps in the order you will do them, each a few words naming something you will actually do with the app (find the source; find where the variance sits; look for the why in the downtime log; price it; build the report). The person watches the list. Planned again half-way, with the same goal words, it keeps what each step had come to and replaces only the steps whose words changed — use that when a result changes the rest of the work. Then start on the step in hand in the same go — never stop after planning.',
    input_schema: obj({ goal: str('The job, in the person\u2019s words', 300), steps: { type: 'array', minItems: 2, maxItems: 8, items: { type: 'string', maxLength: 140 } } }, ['goal', 'steps']),
  },
  {
    name: 'job_step',
    kind: 'local',
    description: 'Move one step of the job in hand: doing when you start it, done with a few words of what it found (the figure, the name, what was made), blocked with why (the data is not there, a permission is missing \u2014 then go on to the next; never invent your way past it), skipped when it turned out not to be needed. Call it in the SAME go as the step\u2019s own work, never in a go of its own. It says the next step back; when nothing is left the job is finished and you give the person the result.',
    input_schema: obj({ step: { type: 'integer', minimum: 1, maximum: 8, description: 'The step\u2019s number in the plan' }, status: { type: 'string', enum: ['doing', 'done', 'blocked', 'skipped', 'todo'] }, note: str('What it found, or why it is blocked \u2014 a few words', 240) }, ['step', 'status']),
  },
  // ── Tool intelligence (10 November, docs/AI-TOOL-INTELLIGENCE.md) ─────────────────────────────────────────────────────
  {
    name: 'tool_intel',
    kind: 'read',
    description: 'What a tool does and cannot do, when to use it and what instead, what it needs, how much is enough, how each input can be got (and which ways are not possible yet), and each OPERATION’s level: 1 by conversation, 2 by conversation with evidence, 3 with the person on the page (what they must do, and the hand-over words), 4 not supported (why, and the manual way). Read it before choosing how to get evidence, and before telling the person what you can or cannot do with a tool.',
    input_schema: obj({ tool: str('The tool’s key (stops, capability, spaghetti, linestandard …)', 40) }, ['tool']),
  },
  {
    name: 'assess_evidence',
    kind: 'read',
    description: 'For a tool on a line: what the app already holds (its records and their age, or the stops and how sure they are), what it still needs, whether that is enough, and the best way to get the rest. Run it before asking the person for any figure — never ask for figures to be typed where the records or a live measurement can give them.',
    input_schema: obj({ tool: str('The tool’s key', 40), lineId: str('The line', 80) }, ['tool']),
  },
  {
    name: 'pareto',
    kind: 'read',
    description: 'Rank where the time goes from every source there is, each KEPT APART by how it is known and never added together: the line’s stops timed by stopwatch (measured), typed after the fact (reported), tapped as instants (counted — how often, no minutes), a downtime file read in code (importId — imported), and figures the person said in this conversation (reported: each reason with minutes and/or stops, exactly as said, never estimated). Says which source leads and by what (time lost, or only how often), the share and the vital few, each line’s own leader when several, the period and how it moved, how sure (thin, fair, solid) and what would make it enough, frequency without duration and duration without frequency, and any figures that do not agree. With nothing to rank it says so and how to get it. Never draw a Pareto from the problem as said.',
    input_schema: obj({
      lineId: str('The line', 80), lineIds: { type: 'array', maxItems: 8, items: { type: 'string', maxLength: 80 }, description: 'Several lines, each kept as its own' },
      days: { type: 'integer', minimum: 1, maximum: 365, description: 'Days back; 28 by default' }, from: str('From, YYYY-MM-DD', 10), to: str('To, YYYY-MM-DD', 10),
      importId: str('A downtime file read in this conversation (import_table)', 80),
      reported: { type: 'array', maxItems: 40, description: 'Figures the person SAID, as said', items: obj({ category: str('The reason, in their words', 80), minutes: { type: 'number', minimum: 0, description: 'Minutes lost, when said' }, stops: { type: 'integer', minimum: 0, description: 'How many times, when said' } }, ['category']) },
    }),
  },
  {
    name: 'import_table',
    kind: 'read',
    description: 'The downtime files attached in this conversation and read in code — each with its id, the columns found (reason, minutes, count, line, date), the rows read and the rows left out with why. Use pareto with its importId to rank it.',
    input_schema: obj({ importId: str('One file read', 80) }),
  },
  {
    name: 'hand_over',
    kind: 'local',
    description: 'A level-3 operation (tool_intel) only the person can do — drawing, dragging, placing on the page, filming, looking at footage, measuring a distance, checking on the floor: opens the page beside the conversation, keeps the step on the subject, and returns exactly what they are to do. Say it plainly — you cannot press buttons, draw or select on the screen — and what happens when they are done.',
    input_schema: obj({ tool: str('The tool’s key', 40), op: str('The operation’s id from tool_intel', 40), studyId: str('The record, when the page is a record’s', 80), lineId: str('The line', 80) }, ['tool', 'op']),
  },
  {
    name: 'handover_state',
    kind: 'read',
    description: 'Whether the step handed over has been done — read from the record (changed since it was handed over), never assumed. done: clear once it has moved and you have read it.',
    input_schema: obj({ done: { type: 'string', enum: ['keep', 'clear'] } }),
  },
  // ── Workbooks attached in the conversation, read on the device (10 November, docs/WORKBOOKS.md) ────────────────────────────────────
  {
    name: 'workbook_profile',
    kind: 'read',
    description: 'What an Excel workbook attached in this conversation holds — read on the person’s device, never sent to you: its sheets (hidden ones said), the header row found on each and what is above it, every column with its type (number, text, date, yes/no, mixed), blanks, words in number columns, errors, formulas and those with no value saved by Excel (the app never recalculates Excel), repeated rows, the same name written more than one way, hidden columns, tables, defined names, and what is in the file but NOT read (pivot tables, external links, connections, a data model, macros, charts). With no sheet: THE MAP — every sheet in a line (its rows, header, columns, the columns listing each value once, its dates, a filter) and the CONNECTIONS between sheets found from their values, not from formulas (a log’s product column holding a master list’s product codes). Run it first, before any question of the workbook. With sheet, that one sheet in full.',
    input_schema: obj({ workbookId: str('The workbook (its id, or its register id) — may be left out only when this conversation holds one workbook', 80), sheet: str('One sheet in full, by name', 120) }),
  },
  {
    name: 'query_workbook',
    kind: 'read',
    description: 'Ask the workbook a question, worked by the app’s code over EVERY row of a sheet (never a sample, never by you): filters, up to three columns to group by, a date column grouped by day, week, month or year, measures — sum, avg, min, max, count (of rows or filled cells), distinct, median, p10, p25, p75, p90, stdev (exact or refused beyond 10,000 values in a group) — and derive (rate, share, change here; never work_out per group). Answers with each group’s figures, the totals, a source cell for each group, unused cells (counted and named), and notes. Quote figures exactly with what they are of; every figure about the workbook comes from here. Text filters ignore case and spaces; mixed spellings are named.',
    input_schema: obj({
      workbookId: str('The workbook (its id, or its register id) — may be left out only when this conversation holds one workbook', 80),
      sheet: str('The sheet, by name', 120),
      lookups: { type: 'array', maxItems: 4, description: 'Values brought from ANOTHER sheet by what each row holds — e.g. each archive row’s product found in PRODUCT MASTER to bring back its £ per pack. Use the CONNECTIONS the map gives. The looked-up value is then a column of this question by its `as` name (group by it, filter on it, add it up, use it in a calc). A row whose value is not found is left blank and counted, never guessed.', items: obj({ as: str('Its name in this question, e.g. "Std £ per pack"', 60), sheet: str('The sheet looked up', 120), match: { type: ['string', 'array'], maxLength: 120, maxItems: 3, items: { type: 'string', maxLength: 120 }, description: 'This sheet’s column holding the key (e.g. the product) — or up to three TOGETHER (date, shift and line)' }, on: { type: ['string', 'array'], maxLength: 120, maxItems: 3, items: { type: 'string', maxLength: 120 }, description: 'That sheet’s column for each, one for one' }, take: { anyOf: [{ type: 'string', maxLength: 120 }, obj({ op: { type: 'string', enum: ['sum', 'avg', 'min', 'max', 'count', 'only'] }, column: { type: 'string', maxLength: 120 } }, ['op', 'column'])], description: 'That sheet’s column to bring back — or { op, column } to bring its rows together for each key FIRST (only: the one value a key holds), so a row here is never doubled' }, parts: { type: 'array', maxItems: 4, items: { type: 'object' }, description: 'As parts below, of THAT sheet’s dates — for on to name' } }, ['as', 'sheet', 'match', 'on', 'take']) },
      calcs: { type: 'array', maxItems: 4, description: 'A sum worked by the app on each row — a column (or a looked-up value, or an earlier calc) times, divided by, plus or minus another column or a number, e.g. downtime minutes × £ a minute. Then a column of this question by its `as` name. Never work it out yourself.', items: obj({ as: str('Its name', 60), a: str('A column', 120), op: { type: 'string', enum: ['*', '/', '+', '-'] }, b: { type: ['string', 'number'], description: 'A column, or a number' } }, ['as', 'a', 'op', 'b']) },
      filters: { type: 'array', maxItems: 8, items: obj({ column: str('The column, by its header (or letter)', 120), op: { type: 'string', enum: ['eq', 'ne', 'in', 'gt', 'gte', 'lt', 'lte', 'between', 'contains', 'blank', 'notblank'] }, value: { type: ['string', 'number'] }, values: { type: 'array', maxItems: 50, items: { type: ['string', 'number'] } }, from: { type: ['string', 'number'], description: 'between: from (a date as YYYY-MM-DD)' }, to: { type: ['string', 'number'], description: 'between: to' } }, ['column', 'op']) },
      parts: PARTS,
      groupBy: { type: 'array', maxItems: 3, items: { type: 'string', maxLength: 120 } },
      time: obj({ column: str('A date column', 120), by: { type: 'string', enum: ['day', 'week', 'month', 'year'] } }, ['column', 'by']),
      measures: { ...MEASURES, items: obj({ op: { type: 'string', enum: [...MEASURE_OPS] }, column: str('The column (count may have none: rows)', 120) }, ['op']) },
      derive: DERIVE, having: HAVING, top: TOP,
      order: obj({ by: { anyOf: [{ type: 'string', enum: ['group'] }, { type: 'integer', minimum: 0, maximum: 9 }], description: '"group", or a measure’s position (0 for the first; derived figures follow)' }, desc: { type: 'boolean' } }, ['by']),
      limit: { type: 'integer', minimum: 1, maximum: 50, description: 'Groups shown; 25 by default' },
    }, ['sheet', 'measures']),
  },
  {
    name: 'workbook_rows',
    kind: 'read',
    description: 'The source rows behind a finding — the rows of a sheet that match the filters, each cell with its reference (Downtime!E1204), so the person can find them in Excel. Use it when they ask to see the data behind a figure, or to check what a column holds before saying what it means.',
    input_schema: obj({
      workbookId: str('The workbook (its id, or its register id) — may be left out only when this conversation holds one workbook', 80),
      sheet: str('The sheet, by name', 120),
      filters: { type: 'array', maxItems: 8, items: obj({ column: str('The column', 120), op: { type: 'string', enum: ['eq', 'ne', 'in', 'gt', 'gte', 'lt', 'lte', 'between', 'contains', 'blank', 'notblank'] }, value: { type: ['string', 'number'] }, values: { type: 'array', maxItems: 50, items: { type: ['string', 'number'] } }, from: { type: ['string', 'number'] }, to: { type: ['string', 'number'] } }, ['column', 'op']) },
      columns: { type: 'array', maxItems: 12, items: { type: 'string', maxLength: 120 } },
      limit: { type: 'integer', minimum: 1, maximum: 20 },
    }, ['sheet']),
  },
  {
    name: 'read_workbook_as',
    kind: 'local',
    description: 'Read an attached workbook the way the PERSON says, then give its first look again by that — worked by the app\'s code, no figure by you. Use it when the first look could not tell which sheet to lead with, when the person says where the headings are ("the headings are on row 5"), what a column is called ("column M is the variance"), which column is the result the business manages by, which column dates the rows, WHAT A COLUMN IS (a rate to average, a total to add up, never added, time lost, money, output), a column to ignore, or WHICH ROWS COUNT (leave out the rows where a column holds a value, or read only those). What is told is THE READING: kept for this customer\'s report and used again, by the app, every time the same report is read — so a correction is always this capability, never a note in your own words. told: true says what has been told; forget: true puts it away and reads the workbook unaided — only on the person\'s word. Several things said at once go in one call. It changes only how the workbook already read on this device is understood — never the file. A heading row above the one the reader took cannot be used without attaching the workbook again; the app says so. Never guess a heading, a row or a result column yourself: ask, then pass their answer here. Say back what it returns.',
    input_schema: obj({
      workbookId: str('The workbook (its id, or its register id) — may be left out only when this conversation holds one workbook', 80),
      sheet: str('The sheet to start with, by name', 120),
      headerRow: { type: 'integer', minimum: 1, maximum: 1048576, description: 'The row of the sheet the headings are written on' },
      rename: { type: 'object', description: 'Columns to call by another name: the column\'s letter or its present heading → the name the person gave it', additionalProperties: { type: 'string', maxLength: 120 } },
      result: str('The column that is the result the business manages by — its heading or its letter', 120),
      date: str('The column that dates each row — its heading or its letter', 120),
      everyRow: { type: 'boolean', description: 'true to read EVERY row when the first look said the workbook\'s own reports leave rows out (it reads on the reports\' basis unless told otherwise); false to go back to the reports\' basis. Only on the person\'s word.' },
      columns: { type: 'object', description: 'What a column IS, as the person said it: the column\'s heading or letter → add (a total to add up) | average (a rate, a percentage, a score — never added) | never (not a figure) | lost (time lost) | money | volume (output)', additionalProperties: { type: 'string', enum: ['add', 'average', 'never', 'lost', 'money', 'volume'] } },
      ignore: { type: 'array', maxItems: 12, items: { type: 'string', maxLength: 120 }, description: 'Columns that are neither a figure nor something to split by — their headings or letters' },
      leaveOut: { type: 'object', description: 'Rows to leave out of every figure: where this column holds this value (leave out the trial runs → column Type, is Trial). The value must be one the column holds.', properties: { column: { type: 'string', maxLength: 120 }, is: { type: 'string', maxLength: 120 } }, required: ['column', 'is'], additionalProperties: false },
      only: { type: 'object', description: 'The ONLY rows to read: where this column holds this value (just Hull → column Site, is Hull)', properties: { column: { type: 'string', maxLength: 120 }, is: { type: 'string', maxLength: 120 } }, required: ['column', 'is'], additionalProperties: false },
      told: { type: 'boolean', description: 'true to say what the person has told about how to read this workbook — nothing is read again' },
      forget: { type: 'boolean', description: 'true to put away what was told about this report and read it unaided. Only when the person asks.' },
    }),
  },
  {
    name: 'workbook_pack',
    kind: 'local',
    description: 'Lay the first look of an attached workbook out as a pack — a report of this conversation, made by the app\'s code with no figure by you: what the workbook holds, the lead figure month by month as a chart, what changed since the same report was last read, the lead figure by each thing it splits by as a chart with what stands out, what moved, and what to know before trusting it. Its card downloads PDF, slides or self-contained HTML; build_report adds to it. Use it when they ask for a pack, a summary to hand over, "something I can show them", or a report of the workbook as it stands.',
    input_schema: obj({ workbookId: str('The workbook (its id) — may be left out when one first look has been worked in this conversation', 80) }),
  },
  // ── My templates (11 November, docs/CONSULTANT-WORKSPACE.md C5): the consultant's own starting points, at any customer ──
  {
    name: 'list_templates',
    kind: 'read',
    description: 'The person\'s OWN templates — documents, check-log lists and custom sheets they saved as theirs (More ▾ › Save as my template), each with its name, what it is of, what it keeps and their note. They belong to the person, at any customer, and are never a customer\'s record. Use it when they say "my site assessment", "my audit checklist", "my usual sheet", before starting one.',
    input_schema: obj({
      kind: { type: 'string', enum: ['doc', 'log', 'sheet'], description: 'Only one kind: a document, a check log, a custom sheet' },
    }),
  },
  {
    name: 'start_from_template',
    kind: 'write',
    description: 'Start a new record from one of the person\'s templates (its id from list_templates) on the line they are working on (and its project, when the work is in one): an ordinary document, check log or custom sheet of that line\'s customer, the template\'s words or checks carried and the template itself unchanged. A check log needs a line. Never invents a template, a method or a tool. The person sees a card and decides.',
    input_schema: obj({
      templateId: str('The template (its id from list_templates)', 80),
      lineId: str('The line it is started on — resolve it first', 80),
      projectId: str('The project, when the work is in one', 80),
      name: str('The new record\'s name, when the person gave one', 120),
    }, ['templateId']),
  },
  // ── Send this email (24 November 2026, docs/LUNA-MAIL.md) ────────────────────────────────────────
  {
    name: 'find_person',
    kind: 'read',
    description: 'Who “Dave” is, among Contacts (a name, a role or a team), People in the app and owners on the customer in hand. Contacts are not app users and this never invites them. One match with an address: return that address. Several: name them and ask which. None, or a name with no address: ask once who they are and for the address. An address typed is used as typed. Never guess an address or pick one of several. Pass customer when the person names a business, even if archived. The signed-in owner can explicitly look up its contacts. For “me”, use the signed-in address.',
    input_schema: obj({ who: str('The name or address, including “me”', 120), customer: str('Only when the person names the business', 120) }, ['who']),
  },
  {
    name: 'draft_email',
    kind: 'read',
    description: 'Preview the recipient, subject and body of a written message, conversation report, chart or recurring customer briefing. Never sends.',
    input_schema: obj({
      to: str('The recipient’s email address, when known', 200),
      who: str('Who they are, to look up with find_person when the address is not yet known', 120),
      subject: str('The subject, when the person gave one; else the artifact’s title', 200),
      message: str('The actual message the person asked to email; omit for a chart, report or fresh recurring briefing', 6000),
      repeat: { type: 'string', enum: ['daily', 'weekly'], description: 'Only when recurring delivery was requested' },
      time: str('London time HH:MM for recurring delivery, default 07:00', 5),
      weekday: { type: 'integer', minimum: 1, maximum: 7, description: 'Weekly ISO weekday, Monday 1 to Sunday 7. Default Monday.' },
      note: str('A covering line above the artifact — no figures of its own', 500),
      chartId: str('A chart in this conversation, when they named one rather than “this”', 80),
      reportId: str('A report in this conversation, when they named one rather than “this”', 80),
    }),
  },
  {
    name: 'send_email',
    kind: 'write',
    description: 'Email one confirmed address from Luna or the connected Outlook mailbox. Always show its own confirmation card (who, subject, a short preview, the attachment) and send only after Send. Use find_person for a name, role or team. For written instructions use message. For this chart or report use its ID, or omit message to use the latest. The report is attached as the HTML the app already exports. When they ask in their own words for a report or briefing on a rhythm, pass repeat and the London time and weekday they meant. A recurring email of this report freezes those words and Resend sends them while the app is shut. A recurring email with no message and no report sends a fresh line and problem briefing. Never invent a schedule they did not ask for. Outlook is not used for a schedule.',
    input_schema: obj({
      to: str('The recipient’s email address — required; never a name alone', 200),
      who: str('Their name, for the card and the To line', 120),
      subject: str('The subject, when the person gave one; else the artifact’s title', 200),
      message: str('The actual message the person asked to email; omit for a chart, report or fresh recurring briefing', 6000),
      repeat: { type: 'string', enum: ['daily', 'weekly'], description: 'Only when recurring delivery was requested' },
      time: str('London time HH:MM for recurring delivery, default 07:00', 5),
      weekday: { type: 'integer', minimum: 1, maximum: 7, description: 'Weekly ISO weekday, Monday 1 to Sunday 7. Default Monday.' },
      note: str('A covering line above the artifact — no figures of its own', 500),
      chartId: str('A chart in this conversation, when they named one rather than “this”', 80),
      reportId: str('A report in this conversation, when they named one rather than “this”', 80),
    }, ['to']),
  },
  {
    name: 'confirm_board_reading',
    kind: 'write',
    description: 'Keep the reading of a photographed board as the source for the documents that follow. Call it only after he has confirmed or corrected the reading. Pass edited when he changed the words. Do not invent a line, a name, or a figure. [unclear] stays until he replaces it.',
    input_schema: obj({ edited: str('The corrected reading, when he changed it', 20000) }),
  },
  {
    name: 'save_board_document',
    kind: 'write',
    description: 'Save the document that is waiting, built from the confirmed board reading, into Artifacts. Call it only after he says to save it. The layout is the app\'s. A figure must already be in the photo, his words, or an earlier document in the set.',
    input_schema: obj({}),
  },
];
