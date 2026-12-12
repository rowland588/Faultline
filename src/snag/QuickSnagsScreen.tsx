import { ActionSources, ActionsFromSource, CreateAction, problemActionSource } from '../ui/ActionFollowUp';
import { problemMachine } from './place';
/* PROBLEMS — THE REGISTER. Rowland, 12 October: "Every single problem allows
 * me to put in what the problem is. And we also want them to be able to track
 * a journey of improvement with it ... so when people go into the meetings ...
 * they can see the journey: this is what it is, it's low risk, this is what
 * we're going to do, this is when we did it, this was what the result was ...
 * I should be able to write any problem ... and assign the problems to where
 * they're going ... I want a fresh start. Don't erase anything."
 *
 * So every problem is worked WHERE IT SITS: tap it and it opens as its own
 * editor — what it is, its priority (Critical · High · Low, RAG with its word),
 * its state, where it belongs (line, machine, job — assigned, never moved
 * away), whose and by when, its pictures (marked by tapping one), what we are
 * going to do, and its JOURNEY: on a day, what was done and what came of it.
 * The journey is on its report card and on the Problems report, for the
 * meeting. A problem assigned to a job stays here and shows on the job too.
 *
 * A FRESH START puts away every problem on the page — kept, never deleted,
 * listed under "Put away" and brought back with a tap (Snag.archivedAt).
 *
 * The counts are the filters (one thing, one place); a line, a job, a person,
 * a word narrow it. The report prints what the page shows (lib/snagsReportPdf). */
import { useCallback, useEffect, useMemo, useState } from 'react';
import { withoutDemo } from '../lib/demo';
import { addLineToFactory, asked, byFloor, liveProductionLines } from '../lib/lines';
import { addSnag, allPaceLines, deleteSnag, inArchivedProject, listAllSnags, listAllPrograms, listAllAssets, listAllStandards, projectWalkIds, listArchivedWorkspaces, listWorkspaces, putTest, putTestItem, listAssets, listSnagAssets, listTests, listTestItems, listPaceTodos, onDataChange, patchSnag, setSnagsStatus, type PaceLineRow, type PaceTodoRow } from '../db';
import { problemCost, type ProblemCost } from '../lib/problemCost';
import { neckOf } from '../lib/lineLoss';
import type { Standard } from '../tools/linestandard/standard';
import { useProjects } from '../lib/useProjects';
import { startLineSixm } from '../lib/lineSixm';
import { useCanStartProjects } from '../cloud/access';
import { planModel } from '../lib/planModel';
import { uid } from '../lib/ids';
import type { SnagCardRow } from '../lib/buildSnagCards';
import { jobGroup, jobOnLine, PRIORITY_RANK, PRIORITY_WORD, type JobGroup, type JobRow, type Priority, type SixMProblem, type SnagRow, type SnagTone, snagsReading } from '../lib/snagsReport';
import { factoryLinesOf, programsOnLine } from '../lib/lineRecords';
import { openRecord } from '../ui/RecordDrawer';
import { useAccessByJob } from '../ui/JobsBoard';
import { useSyncStatus } from '../cloud/session';
import { fixFlag } from '../lib/critical';
import { todayISO } from '../lib/weeks';
import { openIn, saveProblemCardsFor, saveProblemsReportFor } from '../lib/problemsPdf';
import { nav } from '../state/useRoute';
import { EvidenceThumb, EvidenceViewer } from '../ui/Evidence';
import { Evidence } from '../ui/EvidenceDoors';
import { Sheet } from '../ui/Sheet';
import { offerUndo } from '../ui/Undo';
import { Icon } from '../ui/Icon';
import { PageHeader, ViewTabs } from '../ui/parts';
import { Fold } from '../ui/Fold';
import { useClientScope } from '../lib/activeClient';
import { EmptyState } from '../ui/EmptyState';
import { DateInput } from '../ui/DateInput';
import { DraftArea, DraftText } from '../ui/Draft';
import type { MediaRef, Project, Workspace } from '../types';
import type { Asset, Test, TestItem } from '../lib/testing';
import { SNAG_STATUS_META, dueFromInput, dueToInput, type Snag, type SnagAsset, type SnagStatus } from './types';
import { pinSnag } from './quick';
import { openQuickSnag } from './QuickSnag';
import { ToolLinksBlock, raisedFromSaid, useToolRecords } from '../ui/ToolProblems';
import { toolReader } from '../lib/toolPart';
import { useLineRecords } from '../lib/useLineRecords';
import { LeanClosing } from '../ui/Lean';
import { registerClosing } from '../lib/problemsLean';
import { machinesOf } from '../lib/lineRecords';
import { productsOf, type Program } from '../lib/programs';
import { scopeReader } from '../lib/problemScope';
import { WASTES, WASTE_KINDS as WASTE_KINDS_ALL, isWaste, wasteTag } from '../tools/waste/waste';
import { WastePanel, WasteChips } from '../tools/waste/WastePanel';
import { DependsBlock } from '../line/actions/Depends';

/** A change to one problem: its fields, or worked out from the row as it is stored (db patchSnag). */
type SnagChange = Partial<Snag> | ((stored: Snag) => Partial<Snag>);
/** The counts are the filters: everything open, each priority open, the late, the done. */
type Filter = 'open' | Priority | 'late' | 'done';
type Group = 'line' | 'who' | 'waste';

const TONE_CLASS: Record<SnagTone, string> = { g: 'is-g', r: 'is-r', w: 'is-w', a: 'is-a', n: 'is-n' };
/* PRIORITY, RAG (Rowland, 12 October): Critical red, High amber, Low green —
   always with its word beside the colour. */
const PRIO_CLASS: Record<Priority, string> = { critical: 'is-r', high: 'is-a', low: 'is-g' };
const PRIOS: Priority[] = ['critical', 'high', 'low'];
const PrioTag = ({ p }: { p: Priority }) => <span className={'status-pill qsl-prio ' + PRIO_CLASS[p]}>{PRIORITY_WORD[p]}</span>;
const photoRef = (key: string, s?: { media?: MediaRef[] }): MediaRef =>
  s?.media?.find(m => m.blobKey === key) ?? { id: key, kind: 'photo', blobKey: key, mime: 'image/jpeg', capturedAt: 0 };
const NEW_LINE = '__new_line__';
/** The group of problems whose line is gone with an archived project, or archived itself. */
const NO_LINE = '__no_line__';
/** A job's records the page reads its problems and fixes from — a 6M job's problems among them (FLOW-AUDIT #2). */
interface JobData { tests: Test[]; items: TestItem[]; assets: Asset[]; todos: PaceTodoRow[]; cases: SixMProblem[] }
/** A 6M job on a problem's line — where its root cause is found (FLOW-AUDIT #13). */
interface RootOn { id: string; name: string; lineId: string }
const todayInput = () => dueToInput(new Date().setHours(0, 0, 0, 0));

export function QuickSnagsScreen() {
  const { projects, archived: archivedJobs, create: createProject } = useProjects();
  const mayStart = useCanStartProjects();
  const [snags, setSnags] = useState<Snag[] | null>(null);
  const [lines, setLines] = useState<Workspace[]>([]);
  /* the lines' standards, for each line's bottleneck — what a problem's minutes cost (lib/problemCost, FC-154) */
  const [standards, setStandards] = useState<Standard[]>([]);
  const [frames, setFrames] = useState<Map<string, SnagAsset>>(new Map());
  /* the machines each problem's picker offers — its line's, never another's (lib/lineRecords machinesOf; flow audit #14) */
  const rec = useLineRecords();
  const [jobData, setJobData] = useState<Map<string, JobData>>(new Map());
  /* the jobs' lines — which factory line each job is on (lib/lineRecords) */
  const [jobLines, setJobLines] = useState<PaceLineRow[]>([]);
  /* AN ARCHIVED JOB'S OWN WALK — its problems are "Not on a line", never under the
     archived name (Rowland, 12-13 October: "the bloody title 2A2B ... doesn't exist
     because it's an archive project"). A LINE of the factory is never away: Line 2B
     stays Line 2B, its problems on it, whatever became of the job that first named
     it (13 October: "archive is causing issues ... once and for all"). */
  const [awayLines, setAwayLines] = useState<Set<string>>(new Set());
  /* the lines of Your factory, in floor order — what every line box offers */
  const [factory, setFactory] = useState<Workspace[]>([]);
  /* lines archived themselves — their names kept, so a problem left on one says where it is */
  const [shelved, setShelved] = useState<Workspace[]>([]);
  /* the order the rows stood in when a problem was opened — kept while any is open, so a changed priority never moves the row from under the finger */
  const [frozen, setFrozen] = useState<Map<string, number> | null>(null);
  /* the last problem saved, for the word "Saved" on it */
  const [savedOn, setSavedOn] = useState<{ id: string; at: number } | null>(null);
  const [filter, setFilter] = useState<Filter>('open');
  const [group, setGroup] = useState<Group>('line');
  /* opened from a line's own page: on that line, the problem tapped there open */
  const scopedProject = asked('project');
  const onLineTab = !!asked('line');
  const [lineF, setLineF] = useState(() => asked('line') ?? 'all');
  /* the line this page was opened from — the way back to it (FLOW-AUDIT #22) */
  const [fromLine] = useState(() => asked('line'));
  /* the problem tapped on the line's page, brought into view once it is drawn (FLOW-AUDIT #22) */
  const [toShow, setToShow] = useState(() => asked('open'));
  /* opened as a project's Problems (docs/STRUCTURE.md §5.2, B2): on that project */
  const [jobF, setJobF] = useState(() => asked('project') ?? 'all');
  const [whoF, setWhoF] = useState('all');
  const [search, setSearch] = useState('');
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [opened, setOpened] = useState<Set<string>>(() => new Set(asked('open') ? [asked('open') as string] : []));
  /* a problem asked for in the address while the page is already open — a line's page or an action tapped
     without a reload — opens too (the first was read once at mount; the inventory's #/snags?open= found it shut) */
  useEffect(() => {
    const on = () => { const id = asked('open'); if (id) { setOpened(p => (p.has(id) ? p : new Set([...p, id]))); setToShow(id); } };
    window.addEventListener('hashchange', on);
    return () => window.removeEventListener('hashchange', on);
  }, []);
  const [setting, setSetting] = useState(false);
  const [showAway, setShowAway] = useState(false);
  const [busy, setBusy] = useState<'' | 'report' | 'cards'>('');
  const [starting, setStarting] = useState('');
  const [viewing, setViewing] = useState<{ snagId?: string; media: MediaRef } | null>(null);
  /* THE ACTIVE CLIENT (lib/activeClient, docs/CONSULTANT-WORKSPACE.md C1): only its problems and projects; under All customers each row says whose */
  const cs = useClientScope();
  const liveJobs = useMemo(() => projects.filter(p => !p.archivedAt && cs.project(p.id)), [projects, cs]);
  /* who may change a project's own problems — a client of it reads them (lib/access) */
  const accessOn = useAccessByJob(projects);
  /* the tool records a problem was raised from or is linked to (docs/TOOL-PROBLEMS.md), said on its row */
  const toolRecords = useToolRecords();
  /* a change the cloud refused is said here, never left to look saved (13 October) */
  const sync = useSyncStatus();
  const refusedHere = (sync.refused ?? []).filter(r => r.kind === 'snags' || r.kind === 'test_items' || r.kind === 'tests');
  const jobKey = liveJobs.map(p => p.id).join(',');
  /* the 6M jobs among them — their problems are read off their fishbones */
  const sixmKey = liveJobs.filter(p => planModel(p) === 'board').map(p => p.id).join(',');

  const load = useCallback(async () => {
    const [every, ws, stds] = await Promise.all([listAllSnags(), listWorkspaces(), listAllStandards()]);
    setStandards(stds);
    /* the demo line's made-up problems are never here */
    const all = withoutDemo(every, ws).filter(s => !s.deletedAt);
    setSnags(all.sort((a, b) => b.raisedAt - a.raisedAt)); setLines(withoutDemo(ws.map(w => ({ ...w, workspaceId: w.id })), ws).sort(byFloor));   /* offered in floor order (Your factory) */
    setShelved(await listArchivedWorkspaces());
    const [walks, floor] = await Promise.all([projectWalkIds(), liveProductionLines(ws)]);
    setFactory(floor);
    const away = await Promise.all(ws.filter(w => walks.has(w.id)).map(async w => [w.id, await inArchivedProject(w.id)] as const));
    setAwayLines(new Set(away.filter(([, a]) => a).map(([id]) => id)));
    const wsIds = [...new Set(all.filter(s => s.assetId).map(s => s.workspaceId))];
    const fr = new Map<string, SnagAsset>();
    for (const a of (await Promise.all(wsIds.map(id => listSnagAssets(id)))).flat()) fr.set(a.id, a);
    setFrames(fr);
    /* EVERY PROJECT'S PROBLEMS AND FIXES — this page holds everything
       (Rowland, 12 October: "everything should still stay in the control
       problem page, because that's the page that has everything. That's the
       page I do the report on"). */
    const ids = jobKey.split(',').filter(Boolean);
    const sixm = new Set(sixmKey.split(',').filter(Boolean));
    const jd = new Map<string, JobData>();
    /* a 6M job's problems, as its fishbone has them (lib/useProblems) — read only when there is a 6M job */
    const fish = sixm.size ? await import('../lib/useProblems') : undefined;
    await Promise.all(ids.map(async pid => {
      const [tests, items, assets, todos, cases] = await Promise.all([listTests(pid), listTestItems(pid), listAssets(pid), listPaceTodos(pid),
        fish && sixm.has(pid) ? fish.sixMProblemsOf(pid) : Promise.resolve([] as SixMProblem[])]);
      jd.set(pid, { tests, items, assets, todos, cases });
    }));
    setJobData(jd);
    setJobLines(await allPaceLines());
  }, [jobKey, sixmKey]);
  useEffect(() => { void load(); return onDataChange(() => void load()); }, [load]);

  /* an archived job's walk, or a line archived itself: "Not on a line"; a line of the factory: its name */
  const lineName = useCallback((id: string) => (id === NO_LINE || awayLines.has(id) || shelved.some(w => w.id === id)
    ? 'Not on a line' : lines.find(w => w.id === id)?.name ?? 'Not on a line'), [lines, awayLines, shelved]);
  /* the rows name a project in use only — an archived project's name never heads or tags a row (13 October) */
  const liveJobName = useCallback((id?: string) => (id ? projects.find(p => p.id === id)?.name : undefined), [projects]);
  /* the problem's own project box names it, archived or not, so it can be seen and changed (13 October audit) */
  const jobName = useCallback((id?: string) => {
    if (!id) return undefined;
    const live = projects.find(p => p.id === id);
    if (live) return live.name;
    const gone = archivedJobs.find(p => p.id === id);
    return gone ? `${gone.name} — archived project` : undefined;
  }, [projects, archivedJobs]);
  const byId = useMemo(() => new Map((snags ?? []).map(s => [s.id, s])), [snags]);
  /* NOT ON A LINE (Rowland, 13 October: "the problems that are under it right now are needed. Don't
     delete them. I've used them. The thing that needs removing is just the bloody title 2A2B. That
     doesn't exist because it's an archive project"): a problem on a line of an archived project, or on a
     line archived itself, stays on the page — worked, counted, on the report — under "Not on a line",
     never under the archived name; each put on a line in use when wanted. */
  const goneLines = useMemo(() => new Set([...awayLines, ...shelved.map(w => w.id)]), [awayLines, shelved]);
  const here = useMemo(() => (snags ?? []).filter(s => !s.archivedAt && cs.record(s)), [snags, cs]);
  const frameName = (s: Snag) => (s.assetId ? frames.get(s.assetId)?.name : undefined);

  const away = useMemo(() => (snags ?? []).filter(s => s.archivedAt && cs.record(s)
    && (jobF === 'all' || s.projectId === jobF)
    && (lineF === 'all' || (lineF === NO_LINE ? goneLines.has(s.workspaceId) : s.workspaceId === lineF)))
    .sort((a, b) => (b.archivedAt ?? 0) - (a.archivedAt ?? 0)), [snags, cs, lineF, jobF, goneLines]);
  /* Narrowed by line, job, person and words first — the counts then count what is left. */
  const words = search.trim().toLowerCase();
  const narrowed = useMemo(() => here.filter(s =>
    (lineF === 'all' || (lineF === NO_LINE ? goneLines.has(s.workspaceId) : s.workspaceId === lineF)) && (jobF === 'all' || s.projectId === jobF)
    && (whoF === 'all' || (whoF === '' ? !s.owner?.trim() : s.owner?.trim() === whoF))
    && (!words || `${s.problem} ${s.latestUpdate ?? ''} ${s.targetAsset ?? ''} ${s.owner ?? ''} ${s.proposedSolution ?? ''} ${(s.journey ?? []).map(j => `${j.did} ${j.result ?? ''}`).join(' ')}`.toLowerCase().includes(words))), [here, lineF, jobF, whoF, words, goneLines]);
  /* Each project's own problems (with no fix yet) and its fixes — a
     stage-gate job's — or a 6M job's problems on their fishbones and its
     actions that came from a problem (lib/snagsReport jobGroup), narrowed as
     the problems are. A LINE CHOSEN KEEPS THE JOBS ON IT, narrowed to that
     line (FLOW-AUDIT #2: "filtering the register by line drops every job
     problem" — Line 7 showed one Low problem while the job on it held a
     Critical); only "Not on a line" has no job's. */
  const jobGroups = useMemo(() => (lineF === NO_LINE ? [] : [...jobData.entries()].flatMap(([pid, all]) => {
    const p = liveJobs.find(x => x.id === pid);
    if (!p || (jobF !== 'all' && jobF !== pid)) return [];
    const d = lineF === 'all' ? all : jobOnLine(all, pid, lineF, jobLines);
    if (!d) return [];
    const gated = planModel(p) === 'commissioning';
    const g = jobGroup({ projectId: pid, job: p.name, tests: gated ? d.tests : [], items: gated ? d.items : [], assets: d.assets, todos: gated ? [] : d.todos,
      cases: planModel(p) === 'board' ? d.cases : [], snags: snags ?? [], lineName });
    const rows = g.rows.filter(r => (whoF === 'all' || (whoF === '' ? !r.who : r.who === whoF))
      && (!words || `${r.what} ${r.where} ${r.fixWhat ?? ''} ${r.who ?? ''}`.toLowerCase().includes(words)));
    return rows.length ? [{ ...g, rows }] : [];
  })), [jobData, jobLines, liveJobs, lineF, jobF, whoF, words, snags, lineName]);
  /* WHAT A PROBLEM COSTS THE LINE A DAY while it is open (lib/problemCost; knowledge/specs/FC-154-problem-cost.md):
     its typed minutes, by its line's cost model and the line's bottleneck (Line capacity's) — one source for the
     row, the editor, the card, the report and the closing line */
  const costOf = useCallback((s: Snag): ProblemCost | undefined => problemCost(s, problemMachine(s, s.assetId ? frames.get(s.assetId)?.name : undefined),
    lines.find(w => w.id === s.workspaceId) ?? shelved.find(w => w.id === s.workspaceId), neckOf(standards, s.workspaceId)), [frames, lines, shelved, standards]);
  /* the program names a problem's link is read through (lib/problemScope) */
  const [allPrograms, setAllPrograms] = useState<Program[]>([]);
  useEffect(() => { let on = true; const load = () => void listAllPrograms().then(p => { if (on) setAllPrograms(p); }); load(); const off = onDataChange(load); return () => { on = false; off(); }; }, []);
  const scopeOf = useMemo(() => scopeReader(allPrograms), [allPrograms]);
  const toolOf = useMemo(() => toolReader(toolRecords ?? []), [toolRecords]);
  const reading = useMemo(() => snagsReading({
    snags: narrowed.map(s => (goneLines.has(s.workspaceId) ? { ...s, workspaceId: NO_LINE } : s)), lineName, jobName: liveJobName, became: new Map(), register: true, jobs: jobGroups,
    assetName: s => (s.assetId ? frames.get(s.assetId)?.name : undefined),
    stillOf: s => (s.assetId ? frames.get(s.assetId)?.stillKey : undefined),
    costOf, scopeOf, toolOf,
  }), [narrowed, lineName, liveJobName, frames, jobGroups, goneLines, costOf, scopeOf, toolOf]);
  const c = reading.counts;

  /* What the chosen count shows. */
  const shownLines = useMemo(() => {
    const keep = (r: SnagRow) => (filter === 'open' ? r.status !== 'closed' : filter === 'late' ? r.late : filter === 'done' ? r.status === 'closed' : r.status !== 'closed' && r.priority === filter);
    /* a problem being worked stays in view until it is closed up — closing it, or changing its priority, never takes it from under the finger (13 October audit) */
    const at = (id: string) => frozen?.get(id) ?? Number.MAX_SAFE_INTEGER;
    return reading.lines.map(g => ({ ...g, rows: g.rows.filter(r => keep(r) || opened.has(r.id)) }))
      .map(g => (frozen ? { ...g, rows: [...g.rows].sort((a, b) => at(a.id) - at(b.id)) } : g))
      .filter(g => g.rows.length);
  }, [filter, reading, opened, frozen]);
  const groups = useMemo(() => {
    if (group === 'line') return shownLines.map(g => ({ key: g.id, name: g.name, rows: g.rows }));
    /* BY WASTE (FC-005): the eight in the walk's own order — the biggest first — then what is said not to be one, then what is not classed yet */
    if (group === 'waste') {
      const all = shownLines.flatMap(g => g.rows);
      const walk = reading.wastes;
      const order = [...(walk?.lines.map(l => l.kind) ?? []), ...WASTE_KINDS_ALL.filter(k => !walk?.lines.some(l => l.kind === k))];
      const kinds = order.flatMap(k => { const rows = all.filter(r => r.waste === k); return rows.length ? [{ key: `waste:${k}`, name: WASTES[k].name, rows }] : []; });
      const none = all.filter(r => r.notWaste), rest = all.filter(r => !r.waste && !r.notWaste);
      return [...kinds, ...(none.length ? [{ key: 'waste:none', name: 'Not a waste', rows: none }] : []), ...(rest.length ? [{ key: 'waste:unclassed', name: 'Not classed yet', rows: rest }] : [])];
    }
    const by = new Map<string, SnagRow[]>();
    for (const r of shownLines.flatMap(g => g.rows)) by.set(r.owner ?? '', [...(by.get(r.owner ?? '') ?? []), r]);
    return [...by.entries()].map(([who, rows]) => ({ key: `who:${who}`, name: who || 'Nobody yet', rows: rows.sort((a, b) => PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority] || Number(b.late) - Number(a.late) || b.raisedAt - a.raisedAt) }))
      .sort((a, b) => (a.name === 'Nobody yet' ? 1 : 0) - (b.name === 'Nobody yet' ? 1 : 0) || b.rows.filter(x => x.late).length - a.rows.filter(x => x.late).length || a.name.localeCompare(b.name));
  }, [group, shownLines, reading]);
  const shownJobs = useMemo(() => {
    const keep = (r: JobRow) => (filter === 'open' ? r.open : filter === 'late' ? r.late : filter === 'done' ? !r.open : r.open && r.priority === filter);
    return reading.jobs.map(g => ({ ...g, rows: g.rows.filter(keep) })).filter(g => g.rows.length);
  }, [filter, reading]);
  const shownCount = shownLines.reduce((n, g) => n + g.rows.length, 0) + shownJobs.reduce((n, g) => n + g.rows.length, 0);
  const anyJobRows = [...jobData.keys()].length > 0 && reading.jobs.length > 0;

  /* the lines to narrow to — those with a problem, and those a job with something open is on; the line this page was opened on always */
  const jobOn = [...jobData.keys()].filter(pid => liveJobs.some(p => p.id === pid)).flatMap(pid => factoryLinesOf(pid, jobLines)).filter(id => factory.some(w => w.id === id));
  const onLines = [...new Set([...here.map(s => (goneLines.has(s.workspaceId) ? NO_LINE : s.workspaceId)), ...jobOn, ...(lineF !== 'all' ? [lineF] : [])])];
  const onJobs = liveJobs.filter(p => here.some(s => s.projectId === p.id) || reading.jobs.some(g => g.projectId === p.id));
  const owners = [...new Set(here.map(s => s.owner?.trim()).filter((o): o is string => !!o))].sort();
  const toggle = (ids: string[], on: boolean) => setPicked(p => { const n = new Set(p); for (const id of ids) { if (on) n.add(id); else n.delete(id); } return n; });
  const flip = (id: string) => {
    const opening = !opened.has(id);
    if (opening && !opened.size) setFrozen(new Map(shownLines.flatMap(g => g.rows.map(r => r.id)).map((rid, i) => [rid, i])));
    if (!opening && opened.size === 1) setFrozen(null);
    setOpened(o => { const n = new Set(o); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  };
  /* a new view closes up what was open in the last */
  const view = (f: Filter) => { setFilter(f); setOpened(new Set()); setFrozen(null); };
  const chosen = here.filter(s => picked.has(s.id));

  /* WORKING A PROBLEM WHERE IT SITS — every box saves as it is left. */
  useEffect(() => { if (!savedOn) return; const t = window.setTimeout(() => setSavedOn(null), 4000); return () => window.clearTimeout(t); }, [savedOn]);
  /* each box patches its own fields into the row as it is stored now — never the copy this page last drew (FLOW-AUDIT #4) */
  const put = async (id: string, p: SnagChange) => { if (await patchSnag(id, p)) setSavedOn({ id, at: Date.now() }); };
  const machinesFor = (lineId: string, jobId?: string) => { const w = rec.all.find(x => x.id === lineId); return w ? machinesOf(w, rec.machines, rec.jobLines, jobId) : []; };
  /* THE 6M JOBS ON A LINE — where a problem seen on the floor becomes the head of a fish (FLOW-AUDIT #13) */
  const sixmOn = (s: Snag): (RootOn & { canEdit: boolean })[] => liveJobs.filter(p => {
    if (planModel(p) !== 'board') return false;
    if (scopedProject && p.id !== scopedProject) return false;
    if (p.programKey === 'line-recovery' && s.projectId && p.id !== s.projectId) return false;
    return true;
  }).flatMap(p => {
    const wsId = s.workspaceId;
    const l = jobLines.find(x => x.projectId === p.id && x.workspaceId === wsId && !x.deletedAt);
    return l ? [{ id: p.id, name: p.name, lineId: l.id, canEdit: accessOn(p.id).edit }] : [];
  });
  /* FIND THE ROOT CAUSE ›: a 6M problem opened from this one, on that job's line — this one closed as taken there, with Undo — and its fishbone opened */
  const toRootCause = async (s: Snag, j: RootOn) => {
    const { problemFromRegister } = await import('../lib/useProblems');
    const made = await problemFromRegister(s.id, j.id, j.lineId, j.name);
    if (!made) return;
    offerUndo(`Taken to 6M on ${j.name} — its fishbone is open`, made.undo);
    nav(`/project/${j.id}/fishbone?line=${encodeURIComponent(j.lineId)}&problem=${encodeURIComponent(made.problem.id)}`);
  };
  /* START ONE TO FIND ITS ROOT CAUSE: the line has no 6M project, so this tap makes it (lib/lineSixm — the project
     New project makes, named "<line> performance") and goes straight on as Find the root cause › does */
  const startRootCause = async (s: Snag) => {
    const line = factory.find(w => w.id === s.workspaceId);
    if (!line || starting) return;
    setStarting(s.id);
    try {
      const j = await startLineSixm(createProject, { id: line.id, name: line.name });
      await toRootCause(s, j);
    } finally { setStarting(''); }
  };
  /* where a problem taken to 6M went — its 6M problem, on its job's line */
  const rootOf = (s: Snag): { jobId: string; line?: string; job: string } | undefined => {
    if (!s.caseId || !s.projectId) return undefined;
    const c = jobData.get(s.projectId)?.cases.find(x => x.id === s.caseId);
    const job = liveJobName(s.projectId);
    return c && job ? { jobId: s.projectId, job, ...(c.jobLineId ? { line: c.jobLineId } : {}) } : undefined;
  };

  /* FROM A LINE'S PAGE, THE PROBLEM TAPPED THERE IN VIEW (FLOW-AUDIT #22: "it lands at the top ... the opened editor
     is two screens down, behind the Problem button") — scrolled to once it is drawn, its editor below it */
  useEffect(() => {
    if (!toShow || !snags) return;
    const el = document.getElementById(`problem-${toShow}`);
    if (!el) return;
    el.scrollIntoView({ block: 'start' });
    setToShow(undefined);
  }, [toShow, snags, groups]);

  /* WHAT IS SHOWN, IN WORDS — the report's title and the cards' note. */
  const FILTER_TITLE: Record<Filter, string> = { open: 'Every problem open', critical: 'Critical problems', high: 'High-priority problems', low: 'Low-priority problems', late: 'Every problem late', done: 'Done' };
  const title = [FILTER_TITLE[filter], lineF !== 'all' ? `on ${lineName(lineF)}` : '', jobF !== 'all' ? `for ${jobName(jobF) ?? 'a project'}` : '',
    whoF !== 'all' ? (whoF ? `— ${whoF}'s` : '— nobody’s yet') : '', search.trim() ? `— “${search.trim()}”` : '',
    cs.filtering ? `— ${cs.client}` : cs.all ? '— all clients' : ''].filter(Boolean).join(' ');
  const report = async () => {
    if (busy) return;
    setBusy('report');
    try {
      const { saveSnagsReport } = await import('../lib/buildSnagsReport');
      await saveSnagsReport({ ...reading, lines: shownLines, jobs: shownJobs, moved: [] }, title);
    } catch (e) {
      console.error('problems report failed', e);
      window.alert('Sorry — the report could not be made. Please try again.');
    } finally { setBusy(''); }
  };
  /* PUT ON A LINE — a project's own problem taken into the room as a problem on a line (any line, a new one), its words,
     pictures, priority, whose and day carried; it stays for its project until another is chosen; the project's record is
     marked sorted, saying where it went (13 October: "put the stuff on 2A and assign it to 2B") */
  const toLine = async (pid: string, item: TestItem, to: string) => {
    let wsId = to, name = lines.find(w => w.id === to)?.name ?? 'the line';
    if (to === NEW_LINE) { const typed = window.prompt('The new line’s name')?.trim(); if (!typed) return; wsId = (await addLineToFactory(typed)).id; name = typed; }
    const t = Date.now();
    const made: Snag = {
      id: uid(), workspaceId: wsId, problem: item.what, status: 'open', raisedAt: item.createdAt ?? t, updatedAt: t, projectId: pid,
      media: item.media ?? [], priority: item.critical ? 'critical' : item.risk ? 'high' : 'low',
      ...(item.owner?.trim() ? { owner: item.owner.trim() } : {}), ...(item.due ? { dueAt: dueFromInput(item.due) } : {}),
    };
    await addSnag(made);
    await putTestItem({ ...item, doneAt: t, note: `${item.note ? `${item.note}\n` : ''}Taken to the factory’s Problems — on ${name}`, updatedAt: t });
    setOpened(new Set([made.id])); setFrozen(null);
    offerUndo(`Saved — now a problem on ${name}`, async () => { await deleteSnag(made.id); await putTestItem({ ...item, updatedAt: Date.now() }); });
  };
  const jobCard = async (row: JobRow, job: string) => {
    if (busy) return;
    setBusy('cards');
    try {
      const { saveProblemCards } = await import('../lib/buildSnagCards');
      await saveProblemCards([{ job: { row, job } }], job);
    } catch (e) {
      console.error('problem card failed', e);
      window.alert('Sorry — the report card could not be made. Please try again.');
    } finally { setBusy(''); }
  };
  /* A GROUP ON PAPER — a line's, a person's or a project's: its report or
     its cards, whatever is still open in it (lib/problemsPdf). */
  const pdfGroup = async (kind: 'report' | 'cards', name: string, list: Snag[], jobs: JobGroup[]) => {
    if (busy) return;
    setBusy(kind === 'report' ? 'report' : 'cards');
    try {
      if (kind === 'report') {
        await saveProblemsReportFor({ title: `${name} — problems`, snags: list, jobs, lineName, jobName,
          assetName: s => frameName(s), stillOf: s => (s.assetId ? frames.get(s.assetId)?.stillKey : undefined), scopeOf, toolOf });
      } else {
        await saveProblemCardsFor({ name, lineRows: list.map(lineCard), jobRows: jobs.flatMap(g => g.rows.map(row => ({ row, job: g.job }))) });
      }
    } catch (e) {
      console.error('problems pdf failed', e);
      window.alert('Sorry — the PDF could not be made. Please try again.');
    } finally { setBusy(''); }
  };
  const lineCard = (s: Snag): SnagCardRow => ({ snag: s, asset: s.assetId ? frames.get(s.assetId) : undefined, assetName: problemMachine(s, frameName(s)) ?? 'No machine named', ...(scopeOf(s) ? { scope: scopeOf(s) } : {}), ...(toolOf(s) ? { fromTool: toolOf(s) } : {}), ...(costOf(s) || isWaste(s.waste) ? { cost: [isWaste(s.waste) ? `Waste: ${WASTES[s.waste].name}.` : '', costOf(s)?.words ?? ''].filter(Boolean).join(' ') } : {}) });
  const cards = async (list: Snag[]) => {
    if (busy || !list.length) return;
    setBusy('cards');
    try {
      const { saveProblemCards } = await import('../lib/buildSnagCards');
      const one = new Set(list.map(s => s.workspaceId)).size === 1 ? lineName(list[0].workspaceId) : 'problems';
      await saveProblemCards(list.map(s => ({ line: lineCard(s) })), one, list.length > 1 ? title : undefined);
    } catch (e) {
      console.error('problem card failed', e);
      window.alert('Sorry — the report card could not be made. Please try again.');
    } finally { setBusy(''); }
  };

  /* EVERY PROBLEM AS A CARD (Rowland, 13 October: "the cards are great but i
     dont have ability to make a card for all of the problems") — a card each
     for every problem the page shows, the lines' and the projects' own, in
     the order shown; what is shown said on them, as the report says it. */
  const allCards = async () => {
    if (busy || !shownCount) return;
    setBusy('cards');
    try {
      const { saveProblemCards } = await import('../lib/buildSnagCards');
      const lineItems = shownLines.flatMap(g => g.rows).map(r => byId.get(r.id)).filter((x): x is Snag => !!x).map(x => ({ line: lineCard(x) }));
      const jobItems = shownJobs.flatMap(g => g.rows.map(row => ({ job: { row, job: g.job } })));
      await saveProblemCards([...lineItems, ...jobItems], lineF !== 'all' ? lineName(lineF) : 'problems', title);
    } catch (e) {
      console.error('problem cards failed', e);
      window.alert('Sorry — the cards could not be made. Please try again.');
    } finally { setBusy(''); }
  };

  /* A FRESH START — every problem on the page put away, kept, never deleted. */
  const canEditHere = !scopedProject || accessOn(scopedProject).edit;
  const editable = (s: Snag) => !s.projectId || accessOn(s.projectId).edit;
  const archivable = narrowed.filter(editable);
  const restorable = away.filter(editable);
  const freshStart = () => {
    const list = archivable;
    if (!list.length) return;
    if (!window.confirm(`Start fresh? All ${list.length} problem${list.length === 1 ? '' : 's'} on this page will be put away — nothing is deleted. They stay under "Put away" at the foot of the page, and any can be brought back.`)) return;
    const at = Date.now();
    void (async () => {
      for (const s of list) await patchSnag(s.id, { archivedAt: at });
      setPicked(new Set()); setOpened(new Set());
      offerUndo(`${list.length} put away — a fresh start`, async () => { for (const s of list) await patchSnag(s.id, { archivedAt: undefined }); });
    })();
  };
  const bringBack = (list: Snag[]) => void (async () => { for (const s of list) await patchSnag(s.id, { archivedAt: undefined }); })();

  const chip = (f: Filter, n: number, word: string, tone?: 'r' | 'a' | 'g') => (
    <button key={f} type="button" className={'chip' + (filter === f ? ' on' : '') + (tone && n ? ` qsl-chip-${tone}` : '')} aria-pressed={filter === f} onClick={() => view(f)}>
      {word} · {n}
    </button>
  );

  // The register can load before the customer directory after returning from Luna.
  if (!cs.ready) return <div className="wrap qsl" aria-busy="true"><PageHeader title="Problems" /></div>;
  return (
    <div className={'wrap qsl qsl-reg' + (chosen.length ? ' has-bar' : '')}>
      {/* THE PAGE HEADER (docs/STRUCTURE.md §5.4, B3): the register's name, what it says, Problem the one
          thing to do; the report and the cards in Report ▾, Start fresh in More ▾. */}
      <PageHeader
        /* WHERE YOU ARE, said (Rowland, 13 October: "sometimes I don't know when I'm in the control room problem and when I'm
           in the actual line problem ... change the name to control room problem, so when I look at the title, I know where I am");
           since B5 (docs/STRUCTURE.md §5.7, D5) the context bar says where — Factory › Problems, Line 7 › Problems — and the title
           is the one word, Problems */
        title="Problems"
        says={<span className="qsl-says">{snags ? reading.says : 'Opening…'}</span>}
        primary={canEditHere ? { label: 'Add problem', icon: 'camera', run: () => openQuickSnag() } : undefined}
        papers={[
          { label: 'Problems report', for: shownCount ? 'every problem shown, with its plan and journey' : 'no problem shown', disabled: !!busy || !shownCount, make: report },
          { label: 'Problem cards', for: shownCount ? 'a card for every problem shown, for the board' : 'no problem shown', disabled: !!busy || !shownCount, make: allCards },
        ]}
        more={archivable.length > 0 ? [{ label: 'Start fresh', run: freshStart }] : []}
      >
        {/* THE WAY BACK to the line this page was opened from (FLOW-AUDIT #22: "the register has no way back to the line") */}
        {!scopedProject && fromLine && factory.some(w => w.id === fromLine) && (
          <button type="button" className="btn btn-ghost qsl-back" onClick={() => nav(`/lines/${encodeURIComponent(fromLine)}`)}>‹ {lineName(fromLine)}</button>
        )}
        <p className="qsl-path">Write any problem, give it a priority and say where it belongs. Tap one to work it: what we will do, and its journey — on a day, what we did and what came of it.</p>
        {refusedHere.length > 0 && <p className="qsl-refused" role="alert">The cloud did not accept {refusedHere.reduce((n, r) => n + r.rows, 0)} change{refusedHere.reduce((n, r) => n + r.rows, 0) === 1 ? '' : 's'} to problems — kept on this device, not on your others: {refusedHere[0].message}</p>}
      </PageHeader>
      {/* PROBLEMS · ACTION TRACKER — on a line, one tab and two views (16 November, docs/NAV.md: the action tracker is not a tab of its own) */}
      {!scopedProject && fromLine && factory.some(w => w.id === fromLine) && (
        <ViewTabs label="Problems on this line" value="problems" onChange={k => { if (k === 'actions') nav(`/lines/${encodeURIComponent(fromLine)}?view=actions`); }}
          views={[{ key: 'problems', label: 'Problems' }, { key: 'actions', label: 'Action tracker' }]} />
      )}

      {(here.length > 0 || anyJobRows) && <>
        <div className="chip-row qsl-f" role="group" aria-label="Which">
          {chip('open', c.critical + c.high + c.low, 'Open')}
          {chip('critical', c.critical, 'Critical', 'r')}
          {chip('high', c.high, 'High', 'a')}
          {chip('low', c.low, 'Low', 'g')}
          {chip('late', c.late + c.jobLate, 'Late', 'r')}
          {chip('done', c.closed + c.jobDone, 'Done')}
        </div>
        {/* FILTER AND GROUP (19 November — on a phone the line, project and owner pickers, the word search and the three ways to group
            stood as five rows before the first problem): one fold, open at a desk and shut on a phone as every fold is, its line saying
            what is applied; the chips above stay, being the counts and the filters at once */}
        <Fold id="problems-filters" title="Filter and group" says={[
          ...(lineF !== 'all' && !onLineTab ? [lineName(lineF)] : []),
          ...(jobF !== 'all' ? [onJobs.find(p => p.id === jobF)?.name ?? 'one project'] : []),
          ...(whoF !== 'all' ? [whoF || 'Nobody yet'] : []),
          ...(search.trim() ? [`“${search.trim()}”`] : []),
        ].concat(`by ${group === 'line' ? 'line' : group === 'who' ? 'who' : 'waste'}`).join(' · ').replace(/^by/, 'Everything, by')}>
        <div className="qsl-tools">
          {/* on a line's own Problems tab the page stays on that line (27 October: "Where am I?") — every line's
              problems are the Factory's Problems */}
          {!onLineTab && onLines.length > 1 && (
            <select className="text-input qsl-sel" value={lineF} onChange={e => setLineF(e.target.value)} aria-label="Which line">
              <option value="all">All lines</option>
              {onLines.map(id => <option key={id} value={id}>{lineName(id)}</option>)}
            </select>
          )}
          {!scopedProject && onJobs.length > 0 && (
            <select className="text-input qsl-sel" value={jobF} onChange={e => setJobF(e.target.value)} aria-label="Which project">
              <option value="all">Every project</option>
              {onJobs.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
            </select>
          )}
          <select className="text-input qsl-sel" value={whoF} onChange={e => setWhoF(e.target.value)} aria-label="Whose">
            <option value="all">Everybody</option>
            {owners.map(o => <option key={o} value={o}>{o}</option>)}
            <option value="">Nobody yet</option>
          </select>
          <input className="text-input qsl-search" type="search" placeholder="Find a word" value={search} onChange={e => setSearch(e.target.value)} aria-label="Find a problem" />
          <span className="cw-seg" role="group" aria-label="Problems by">
            {(['line', 'who', 'waste'] as Group[]).map(g => (
              <button key={g} type="button" className={'chip' + (group === g ? ' on' : '')} aria-pressed={group === g} onClick={() => { setGroup(g); setOpened(new Set()); setFrozen(null); }}>{g === 'line' ? 'By line' : g === 'who' ? 'By who' : 'By waste'}</button>
            ))}
          </span>
        </div>
        </Fold>
        {/* THE WASTE WALK (FC-005): the eight wastes these problems add up to, ranked, where they are and where each points */}
        {group === 'waste' && reading.wastes && <WastePanel walk={reading.wastes} />}
      </>}

      {snags && here.length === 0 && (
        <EmptyState className="qsl-empty blank-list" title={away.length ? 'A fresh start.' : 'No problems yet.'}
          action={canEditHere ? <button type="button" className="btn btn-primary" onClick={() => openQuickSnag()}><Icon name="camera" size="1.05em" />Add problem</button> : undefined}>
          Write the first — press <b>Add problem</b>, say what is wrong, take a picture if it helps.
        </EmptyState>
      )}
      {snags && (here.length > 0 || anyJobRows) && !groups.length && !shownJobs.length && <p className="sub">None here — try Open, or every line and project.</p>}

      {groups.map(g => {
        const all = g.rows.every(r => picked.has(r.id));
        const late = g.rows.filter(r => r.late).length;
        return (
          <section key={g.key} className="qsl-g">
            <div className="qsl-gh">
              <label className="qsl-tick">
                <input type="checkbox" checked={all} onChange={e => toggle(g.rows.map(r => r.id), e.target.checked)} aria-label={`Tick every problem in ${g.name}`} />
              </label>
              <h2>{g.name}</h2>
              <span className="sub">{g.rows.length} problem{g.rows.length === 1 ? '' : 's'}{late ? <> · <b className="qsl-late">{late} late</b></> : null}</span>
              {/* the group on paper — its report, or a card each */}
              {(() => {
                const list = g.rows.map(r => byId.get(r.id)).filter((x): x is Snag => !!x);
                const n = openIn(list, []);
                return (
                  <span className="qsl-gh-pdf">
                    <button type="button" className="btn btn-ghost btn-sm" disabled={!!busy || !n} aria-label={`Report for ${g.name} (PDF)`} onClick={() => void pdfGroup('report', g.name, list, [])}><Icon name="document" size="1em" />Report</button>
                    <button type="button" className="btn btn-ghost btn-sm" disabled={!!busy || !n} aria-label={`Report cards for ${g.name} (PDF)`} onClick={() => void pdfGroup('cards', g.name, list, [])}>Cards</button>
                  </span>
                );
              })()}
            </div>
            <ul className="qsl-rows">
              {g.rows.map(r => {
                const s = byId.get(r.id);
                if (!s) return null;
                const last = r.journey[r.journey.length - 1];
                const isOpen = opened.has(r.id);
                return (
                  <li key={r.id} id={`problem-${r.id}`} className={'qsl-row qsl-work preg-row' + (picked.has(r.id) ? ' is-picked' : '') + (r.late ? ' is-late' : '') + (isOpen ? ' is-open' : '')}>
                    <label className="qsl-tick">
                      <input type="checkbox" checked={picked.has(r.id)} onChange={e => toggle([r.id], e.target.checked)} aria-label={`Tick: ${r.what}`} />
                    </label>
                    {r.photo && <EvidenceThumb media={photoRef(r.photo, s)} size={52} onClick={() => setViewing({ snagId: s.media?.some(m => m.blobKey === r.photo) ? s.id : undefined, media: photoRef(r.photo as string, s) })} />}
                    <button type="button" className="qsl-open" aria-expanded={isOpen} onClick={() => flip(r.id)}>
                      {!r.photo && <span className="qsl-nopic" aria-hidden><Icon name="camera" size={18} /></span>}
                      <span className="qsl-body">
                        <span className="qsl-what"><PrioTag p={r.priority} />{r.what}</span>
                        <span className="qsl-meta">{[cs.all ? cs.whose(s) : '', group === 'who' ? r.line : '', r.machine ?? '', r.scope ?? '', r.waste && group !== 'waste' ? wasteTag(r.waste) : '', r.forJob ? `for ${r.forJob}` : '', r.owner ?? 'nobody yet'].filter(Boolean).join(' · ')}</span>
                        {r.cost && <span className="qsl-meta qsl-cost">{r.cost.short}</span>}
                        {s.tools?.length ? <span className="qsl-meta qsl-from" data-raised-from>{raisedFromSaid(s, toolRecords)}</span> : null}
                        {last
                          ? <span className="qsl-meta preg-last">{r.journey.length} step{r.journey.length === 1 ? '' : 's'} — {last.day}: {last.did}{last.result ? ` → ${last.result}` : ''}</span>
                          : r.plan ? <span className="qsl-meta preg-last">Plan: {r.plan}</span> : null}
                      </span>
                      <span className="preg-right">
                        {savedOn?.id === r.id && <span className="preg-saved" role="status">Saved</span>}
                        <span className={'status-pill qsl-state ' + TONE_CLASS[r.tone]}>{r.word}</span>
                        {r.due && <span className={'qsl-dueword ' + TONE_CLASS[r.dueTone ?? 'n']}>{r.due}</span>}
                      </span>
                    </button>
                    {isOpen && <ProblemEditor s={s} edit={!s.projectId || accessOn(s.projectId).edit} lines={factory} projects={liveJobs} cost={costOf(s)}
                      saved={savedOn?.id === s.id && Date.now() - savedOn.at < 4000} lineName={lineName} jobName={jobName}
                      onSave={() => { flip(s.id); setSavedOn({ id: s.id, at: Date.now() }); }} machines={machinesFor(s.workspaceId, s.projectId)} frame={s.assetId ? frames.get(s.assetId) : undefined}
                      put={p => void put(s.id, p)} onView={m => setViewing({ snagId: s.id, media: m })} busy={busy}
                      sixm={sixmOn(s)} onRoot={j => void toRootCause(s, j)} rootOf={rootOf(s)}
                      onStart={mayStart && !scopedProject ? () => void startRootCause(s) : undefined} starting={starting === s.id}
                      onCard={() => void cards([s])} onWalk={() => nav(`/w/${s.workspaceId}/asset/${s.assetId}`)}
                      onDelete={() => { if (window.confirm('Delete this problem? Its photos and everything written about it go with it.\n\nUndo brings it back for a few seconds.')) void deleteSnag(s.id).then(back => offerUndo(`Deleted “${s.problem.trim().length > 40 ? s.problem.trim().slice(0, 39) + '…' : s.problem.trim() || 'the problem'}”`, back)); }} />}
                  </li>
                );
              })}
            </ul>
          </section>
        );
      })}

      {/* ON THE PROJECTS — each project's own problems and fixes, here with
          everything else and on the report (12 October); each opens out,
          and is worked on its project. */}
      {shownJobs.length > 0 && <h2 className="qsl-kind-h">On the projects <span className="sub">— raised on a project's own stages or its fishbone, with what puts each right</span></h2>}
      {shownJobs.map(g => <JobProblems key={`job:${g.projectId}`} g={g} all={reading.jobs.find(x => x.projectId === g.projectId) ?? g}
        data={jobData.get(g.projectId)} canEdit={accessOn(g.projectId).edit} lines={factory}
        onToLine={(item, to) => void toLine(g.projectId, item, to)}
        opened={opened} flip={flip} busy={!!busy} onView={m => setViewing({ media: m })}
        onCard={r => void jobCard(r, g.job)}
        onPdf={kind => { const full = jobGroups.find(x => x.projectId === g.projectId) ?? g; void pdfGroup(kind, g.job, here.filter(s => s.projectId === g.projectId), [full]); }}
        onOpen={r => (r.kind === 'action' ? nav(`/project/${r.projectId}/board?a=${encodeURIComponent(r.id)}`)
          /* a 6M problem: its fishbone, on its line */
          : r.kind === 'case' ? nav(`/project/${r.projectId}/fishbone?${r.jobLineId ? `line=${encodeURIComponent(r.jobLineId)}&` : ''}problem=${encodeURIComponent(r.id)}`)
          : openRecord(r.projectId, r.id))}
        onList={() => { const p = liveJobs.find(x => x.id === g.projectId); nav(p && planModel(p) === 'commissioning' ? `/project/${g.projectId}/fixes` : `/project/${g.projectId}/board`); }} />)}

      {/* PUT AWAY BY A FRESH START — kept, never deleted, brought back with a tap. */}
      {away.length > 0 && (
        <section className="qsl-g preg-away">
          <button type="button" className="linkish" aria-expanded={showAway} onClick={() => setShowAway(v => !v)}>{showAway ? '▾' : '▸'} Put away by a fresh start — {away.length}</button>
          {showAway && <>
            <ul className="qsl-rows">
              {away.map(s => (
                <li key={s.id} className="qsl-row preg-away-row">
                  <span className="qsl-body">
                    <span className="qsl-what"><PrioTag p={s.priority ?? 'low'} />{s.problem?.trim() || 'A picture, no words yet'}</span>
                    <span className="qsl-meta">{lineName(s.workspaceId)}{s.projectId && jobName(s.projectId) ? ` · ${jobName(s.projectId)}` : ''} · put away {new Date(s.archivedAt as number).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}</span>
                  </span>
                  {editable(s) && <button type="button" className="btn btn-ghost" onClick={() => bringBack([s])}>Bring back</button>}
                </li>
              ))}
            </ul>
            {restorable.length > 0 && <button type="button" className="btn" onClick={() => bringBack(restorable)}>Bring them all back</button>}
          </>}
        </section>
      )}

      {chosen.length > 0 && (
        <div className="qsl-bar" role="region" aria-label="Ticked problems">
          <span><b>{chosen.length}</b> ticked</span>
          <select className="text-input qsl-sel qsl-bar-prio" value="" aria-label="Priority of every ticked problem" onChange={e => {
            const v = e.target.value as Priority; if (!v) return;
            const before = chosen.map(x => ({ ...x }));
            void (async () => { for (const x of chosen) await patchSnag(x.id, { priority: v }); setPicked(new Set()); setOpened(new Set()); setFrozen(null); offerUndo(`Saved — ${before.length} made ${PRIORITY_WORD[v].toLowerCase()}`, async () => { for (const x of before) await patchSnag(x.id, { priority: x.priority }); }); })();
          }}>
            <option value="">Priority…</option>
            {PRIOS.map(k => <option key={k} value={k}>{PRIORITY_WORD[k]}</option>)}
          </select>
          {/* ASSIGN — where it belongs; it stays here, and shows on the job too */}
          <select className="text-input qsl-sel qsl-bar-job" value="" aria-label="Assign every ticked problem to a project" onChange={e => {
            const v = e.target.value; if (!v) return;
            const before = chosen.map(x => ({ ...x })), pid = v === '-' ? undefined : v;
            void (async () => { for (const x of chosen) await patchSnag(x.id, { projectId: pid }); setPicked(new Set()); setOpened(new Set()); setFrozen(null); offerUndo(`Saved — ${before.length} ${pid ? `assigned to ${jobName(pid)}` : 'on no project'}`, async () => { for (const x of before) await patchSnag(x.id, { projectId: x.projectId }); }); })();
          }}>
            <option value="">Assign to a project…</option>
            {liveJobs.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
            <option value="-">No project</option>
          </select>
          {/* LINE — put the ticked on another line, or a new one (12 October: a
              project archived, its problems still to be put somewhere) */}
          <select className="text-input qsl-sel qsl-bar-line" value="" aria-label="Put every ticked problem on a line" onChange={e => {
            const v = e.target.value; if (!v) return;
            const before = chosen.map(x => ({ ...x }));
            void (async () => {
              let to = v, name = lines.find(w => w.id === v)?.name ?? 'the line';
              if (v === NEW_LINE) {
                const typed = window.prompt('The new line’s name')?.trim();
                if (!typed) return;
                to = (await addLineToFactory(typed)).id; name = typed;
              }
              /* one pinned on a walk stays on its line — it is on that line's walk picture */
              const move = before.filter(x => !x.assetId), stay = before.length - move.length;
              for (const x of move) await patchSnag(x.id, { workspaceId: to });
              setPicked(new Set()); setOpened(new Set()); setFrozen(null);
              offerUndo(`Saved — ${move.length} now on ${name}${stay ? `; ${stay} pinned on a walk stay on their line` : ''}`, async () => { for (const x of move) await patchSnag(x.id, { workspaceId: x.workspaceId }); });
            })();
          }}>
            <option value="">Put on a line…</option>
            {factory.map(w => <option key={w.id} value={w.id}>{w.name}</option>)}
            <option value={NEW_LINE}>A new line…</option>
          </select>
          <button type="button" className="btn" onClick={() => setSetting(true)}>Whose · due</button>
          <button type="button" className="btn" onClick={() => {
            const before = chosen.map(s => ({ ...s }));
            void setSnagsStatus(chosen.map(s => s.id), 'closed').then(() => { setPicked(new Set()); setOpened(new Set()); setFrozen(null); offerUndo(`Saved — ${before.length} closed`, async () => { for (const s of before) await patchSnag(s.id, { status: s.status, closedAt: s.closedAt }); }); });
          }}>Close</button>
          <button type="button" className="btn" disabled={!!busy} onClick={() => void cards(chosen)}>{busy === 'cards' ? 'Making…' : 'Report cards'}</button>
          <button type="button" className="btn qsl-del" onClick={() => {
            const n = chosen.length, them = n === 1 ? 'it' : 'them';
            if (!window.confirm(`Delete ${n} problem${n === 1 ? '' : 's'}? The photos and everything written about ${them} go with ${them}.\n\nUndo brings ${them} back for a few seconds.`)) return;
            /* with Undo, like every delete (ui/Undo) — asked, then gone for good before */
            void (async () => {
              const backs: (() => Promise<void>)[] = [];
              for (const x of chosen) backs.push(await deleteSnag(x.id));
              setPicked(new Set());
              offerUndo(`Deleted ${n} problem${n === 1 ? '' : 's'}`, async () => { for (const b of backs) await b(); });
            })();
          }}>Delete</button>
          <button type="button" className="btn btn-ghost" onClick={() => setPicked(new Set())}>Clear</button>
        </div>
      )}
      {/* THE CLOSING LINE (docs/LEAN-PAGE.md; lib/problemsLean) — the worst open
          problem and where it is; the counted figures are the chips above,
          each its filter, so the page grows no second row of tiles */}
      {snags && <LeanClosing closing={registerClosing(reading)} />}
      {viewing && <EvidenceViewer media={viewing.media} onClose={() => setViewing(null)}
        {...(viewing.snagId ? { onPins: (pins: NonNullable<MediaRef['pins']>) => void pinSnag(viewing.snagId as string, viewing.media.id, pins) } : {})} />}
      {setting && <SetSheet snags={chosen} onClose={() => setSetting(false)} onDone={() => { setSetting(false); setPicked(new Set()); }} />}
    </div>
  );
}

/** ONE PROBLEM, WORKED WHERE IT SITS — every box saves as it is left. */
const KIND_ICON: Record<JobRow['kind'], 'warning' | 'check'> = { problem: 'warning', fix: 'check', action: 'check', case: 'warning' };
const dayOf = (at: number) => new Date(at).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });

/** A PROJECT'S OWN PROBLEMS AND FIXES on the Problems page — each opened out
 *  where it sits, its report card, and worked on its project. */
function JobProblems({ g, all, opened, flip, busy, onView, onCard, onOpen, onList, onPdf, data, canEdit, lines, onToLine }: {
  g: JobGroup; all: JobGroup; opened: Set<string>; flip: (id: string) => void; busy: boolean;
  data?: JobData; canEdit: boolean; lines: Workspace[]; onToLine: (item: TestItem, to: string) => void;
  onView: (m: MediaRef) => void; onCard: (r: JobRow) => void; onOpen: (r: JobRow) => void; onList: () => void;
  /** The project on paper — its own problems and fixes, and the line problems assigned to it. */
  onPdf: (kind: 'report' | 'cards') => void;
}) {
  return (
    <section className="qsl-g qsl-job">
      <div className="qsl-gh">
        <h2>{g.job}</h2>
        <span className="sub">
          {[all.problemsOpen ? `${all.problemsOpen} with no fix yet` : '', all.casesOpen ? `${all.casesOpen} on the fishbone` : '', all.fixesToDo ? `${all.fixesToDo} being fixed` : '', all.done ? `${all.done} done` : ''].filter(Boolean).join(' · ') || 'nothing open'}
          {all.late ? <> · <b className="qsl-late">{all.late} late</b></> : null}
        </span>
        <span className="qsl-gh-pdf">
          <button type="button" className="btn btn-ghost btn-sm" disabled={busy} aria-label={`Report for ${g.job} (PDF)`} onClick={() => onPdf('report')}><Icon name="document" size="1em" />Report</button>
          <button type="button" className="btn btn-ghost btn-sm" disabled={busy} aria-label={`Report cards for ${g.job} (PDF)`} onClick={() => onPdf('cards')}>Cards</button>
        </span>
        <button type="button" className="linkish qsl-jobgo" onClick={onList}>Open {g.job}’s list ›</button>
      </div>
      <ul className="qsl-rows">
        {g.rows.map(r => (
          <li key={r.id} className={'qsl-row qsl-jrow preg-row' + (r.late ? ' is-late' : '')}>
            {r.photo && <EvidenceThumb media={photoRef(r.photo)} size={52} onClick={() => onView(photoRef(r.photo as string))} />}
            <button type="button" className="qsl-open" aria-expanded={opened.has(r.id)} onClick={() => flip(r.id)}>
              {!r.photo && <span className="qsl-nopic" aria-hidden><Icon name={KIND_ICON[r.kind]} size={18} /></span>}
              <span className="qsl-body">
                <span className="qsl-what"><PrioTag p={r.priority} />{r.what}</span>
                {r.fixWhat && <span className="qsl-meta qsl-fixline">Fix: {r.fixWhat}</span>}
                <span className="qsl-meta">{r.where}{r.who ? ` · ${r.who}` : r.kind === 'case' ? '' : ' · nobody yet'}{r.fromSnag ? ` · seen first on ${r.fromSnag.replace(/^a (?:snag|problem) on /, '')}` : ''}</span>
              </span>
              <span className="preg-right"><span className={'status-pill qsl-state ' + TONE_CLASS[r.tone]}>{r.word}</span></span>
            </button>
            {opened.has(r.id) && canEdit && data && r.kind !== 'action' && r.kind !== 'case' && (
              <JobEditor r={r} data={data} job={g.job} lines={lines} busy={busy} onCard={() => onCard(r)} onOpen={() => onOpen(r)} onToLine={onToLine} onDone={() => flip(r.id)} />
            )}
            {opened.has(r.id) && !(canEdit && data && r.kind !== 'action' && r.kind !== 'case') && (
              <div className="qsl-x" role="region" aria-label={`More about ${r.what}`}>
                {r.photo && <div className="qsl-x-pics"><EvidenceThumb media={photoRef(r.photo)} size={96} onClick={() => onView(photoRef(r.photo as string))} /></div>}
                <dl className="qsl-x-facts">
                  <div><dt>Where</dt><dd>{r.where}</dd></div>
                  {r.kind !== 'case' && <div><dt>Whose</dt><dd>{r.who ?? 'nobody yet'}</dd></div>}
                  <div><dt>Now</dt><dd>{r.word}</dd></div>
                  {r.fixWhat && <div><dt>Fix</dt><dd>{r.fixWhat}</dd></div>}
                  <div><dt>Raised</dt><dd>{dayOf(r.at)}</dd></div>
                </dl>
                <div className="qsl-x-acts">
                  <button type="button" className="btn" disabled={busy} onClick={() => onCard(r)}><Icon name="document" size="1.05em" />Report card (PDF)</button>
                  <button type="button" className="btn btn-ghost" onClick={() => onOpen(r)}>{r.kind === 'case' ? 'Open its fishbone ›' : `Work it on ${g.job}`}</button>
                </div>
              </div>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}

/** A PROJECT'S OWN PROBLEM OR FIX, WORKED IN THE ROOM (13 October: "full edit, full changes, it doesn't matter what it
 *  is, this is the power room") — its words, priority, whose, day and where it stands, each kept as it is left; a problem
 *  put on a line becomes one of the room's own. The record is still its project's: what is changed here is changed there. */
function JobEditor({ r, data, job, lines, busy, onCard, onOpen, onToLine, onDone }: {
  r: JobRow; data: JobData; job: string; lines: Workspace[]; busy: boolean;
  onCard: () => void; onOpen: () => void; onToLine: (item: TestItem, to: string) => void; onDone: () => void;
}) {
  const [saved, setSaved] = useState(false);
  const fix = r.kind === 'fix' ? data.tests.find(t => t.id === r.id) : undefined;
  const item = r.kind === 'problem' ? data.items.find(i => i.id === r.id) : fix ? fixFlag(fix.id, data.items).problem : undefined;
  const said = () => { setSaved(true); window.setTimeout(() => setSaved(false), 3000); };
  const putItem = (p: Partial<TestItem>) => { if (item) void putTestItem({ ...item, ...p, updatedAt: Date.now() }).then(said); };
  const putFix = (p: Partial<Test>) => { if (fix) void putTest({ ...fix, ...p, updatedAt: Date.now() }).then(said); };
  const prio: Priority = item?.critical ? 'critical' : item?.risk ? 'high' : 'low';
  const done = fix ? fix.outcome === 'passed' : item?.doneAt != null;
  if (!fix && !item) return null;
  return (
    <div className="pe" role="region" aria-label={`Work ${r.what}`}>
      <label className="pe-f"><span className="pe-k">{fix ? 'THE FIX' : 'WHAT IS THE PROBLEM'}</span>
        <DraftArea value={fix ? fix.title : item?.what ?? ''} rows={2} className="text-input pe-what" ariaLabel={fix ? 'The fix' : 'What is the problem'}
          onSave={v => (fix ? putFix({ title: v.trim() || fix.title }) : putItem({ what: v.trim() || item?.what }))} /></label>
      {item && <div className="pe-f"><span className="pe-k">PRIORITY</span>
        <div className="chip-row" role="group" aria-label="Priority">
          {PRIOS.map(k => <button key={k} type="button" className={'chip qs-prio is-' + k + (prio === k ? ' on' : '')} aria-pressed={prio === k}
            onClick={() => putItem({ critical: k === 'critical', risk: k === 'high' })}>{PRIORITY_WORD[k]}</button>)}
        </div></div>}
      <div className="pe-f"><span className="pe-k">WHERE IT STANDS</span>
        <div className="chip-row" role="group" aria-label="Where it stands">
          <button type="button" className={'chip' + (!done ? ' on' : '')} aria-pressed={!done}
            onClick={() => (fix ? putFix({ outcome: 'planned' }) : putItem({ doneAt: undefined }))}>{fix ? 'To do' : 'Open'}</button>
          <button type="button" className={'chip' + (done ? ' on' : '')} aria-pressed={done}
            onClick={() => (fix ? putFix({ outcome: 'passed', ranOn: fix.ranOn ?? todayISO() }) : putItem({ doneAt: Date.now() }))}>{fix ? 'Done' : 'Sorted'}</button>
        </div></div>
      <div className="pe-row">
        <label className="pe-f"><span className="pe-k">WHOSE</span>
          <DraftText value={(fix ? fix.withWhom : item?.owner) ?? ''} placeholder="Who has it" className="text-input" max={60} ariaLabel="Whose is it"
            onSave={v => (fix ? putFix({ withWhom: v.trim() || undefined }) : putItem({ owner: v.trim() || undefined }))} /></label>
        <label className="pe-f"><span className="pe-k">DUE</span>
          <DateInput className="text-input" value={(fix ? fix.plannedFor : item?.due) ?? ''} aria-label="Due date"
            onCommit={v => (fix ? putFix({ plannedFor: v || undefined }) : putItem({ due: v || undefined }))} /></label>
      </div>
      {r.kind === 'problem' && item && (
        <label className="pe-f"><span className="pe-k">PUT ON A LINE <i className="cw-f-opt">it becomes one of the room's own, for any project</i></span>
          <select className="text-input" value="" aria-label="Put this problem on a line" onChange={e => { if (e.target.value) onToLine(item, e.target.value); }}>
            <option value="">Put on a line…</option>
            {lines.map(w => <option key={w.id} value={w.id}>{w.name}</option>)}
            <option value={NEW_LINE}>A new line…</option>
          </select></label>
      )}
      <div className="qsl-x-acts">
        <button type="button" className="btn btn-primary pe-save" onClick={() => { (document.activeElement as HTMLElement | null)?.blur(); window.setTimeout(onDone, 60); }}>Save</button>
        {saved && <span className="pe-saved" role="status">Saved</span>}
        <button type="button" className="btn" disabled={busy} onClick={onCard}><Icon name="document" size="1.05em" />Report card (PDF)</button>
        <button type="button" className="btn btn-ghost" onClick={onOpen}>Open on {job}</button>
      </div>
    </div>
  );
}

function ProblemEditor({ s, edit, lines, projects, machines, frame, put, onView, onCard, onWalk, onDelete, busy, saved, onSave, lineName, jobName, sixm, onRoot, rootOf, onStart, starting, cost }: {
  s: Snag; edit: boolean; lines: Workspace[]; projects: Project[]; machines: string[]; frame?: SnagAsset;
  /** What it costs the line a day while it is open, from its minutes (lib/problemCost, FC-154). */
  cost?: ProblemCost;
  /** The 6M jobs on its line, and whether this person may open a problem on each (lib/access). */
  sixm: (RootOn & { canEdit: boolean })[]; onRoot: (j: RootOn) => void; onStart?: () => void; starting?: boolean;
  /** Where it went, when it was taken to 6M. */
  rootOf?: { jobId: string; line?: string; job: string };
  put: (p: SnagChange) => void; onView: (m: MediaRef) => void; onCard: () => void; onWalk: () => void; onDelete: () => void; busy: string;
  /** "Saved" — said as each box is kept; Save keeps the box being typed in and closes it (12 October: "there's never any saves") */
  saved: boolean; onSave: () => void;
  lineName: (id: string) => string; jobName: (id?: string) => string | undefined;
}) {
  const machine = frame?.name ?? s.targetAsset ?? '';
  const typed = !frame && !!s.targetAsset && !machines.some(m => m.toLowerCase() === s.targetAsset?.trim().toLowerCase());
  const [linePrograms, setLinePrograms] = useState<{ id: string; what: string; products: string[] }[]>([]);
  useEffect(() => {
    let live = true;
    void Promise.all([listAllPrograms(), allPaceLines(), listAllAssets()]).then(([progs, jl, assets]) => {
      if (!live) return;
      const mach = machine.trim().toLowerCase();
      const onLine = programsOnLine(s.workspaceId, progs.filter(p => !p.deletedAt), jl);
      const narrowed = mach
        ? onLine.filter(p => {
          if (!p.assetId) return true;
          const name = assets.find(a => a.id === p.assetId)?.name?.trim().toLowerCase();
          return !name || name === mach;
        })
        : onLine;
      /* the program it is linked to stays offered whatever the machine says (the link is kept, never hidden) */
      const chosen = s.programId ? onLine.find(p => p.id === s.programId) : undefined;
      const shown = narrowed.slice(0, 16);
      if (chosen && !shown.some(p => p.id === chosen.id)) shown.push(chosen);
      setLinePrograms(shown.map(p => ({ id: p.id, what: p.what.trim() || 'Program', products: productsOf(p.runs) })));
    });
    return () => { live = false; };
  }, [s.workspaceId, machine, s.programId]);
  /* CLOSED ASKS WHAT SHOWS IT IS FIXED — one optional line, kept as the last step of its journey and so on its card
     and the Problems report (FLOW-AUDIT #12: "one tap closes it ... its last step read 'Ran 2 h without a jam, then
     jammed again', and it still closed with nothing asked"). Proof is OPEX's fifth move; the 6M asks "Did it work",
     a job's fix its before → after — the register, where most floor problems live, asked nothing. */
  const [closing, setClosing] = useState(false);
  const [proof, setProof] = useState('');
  const setStatus = (status: SnagStatus) => {
    if (status === 'closed' && s.status !== 'closed') { setClosing(true); return; }
    setClosing(false);
    put(cur => ({ status, closedAt: status === 'closed' ? (cur.closedAt ?? Date.now()) : undefined }));
  };
  const close = () => {
    const shown = proof.trim(), t = Date.now();
    put(cur => ({ status: 'closed', closedAt: cur.closedAt ?? t,
      ...(shown ? { closeNote: shown, journey: [...(cur.journey ?? []), { id: uid(), at: t, did: 'Closed', result: shown }] } : {}) }));
    setClosing(false); setProof('');
  };
  const lastStep = [...(s.journey ?? [])].sort((a, b) => b.at - a.at)[0];
  const roots = sixm.filter(j => j.canEdit);
  return (
    <div className="qsl-x pe" role="region" aria-label={`Work on: ${s.problem || 'this problem'}`}>
      <p className="pe-q" aria-hidden>What’s going wrong</p>
      <label className="pe-f pe-wide"><span className="pe-k">WHAT IS THE PROBLEM</span>
        <DraftArea value={s.problem ?? ''} rows={2} className="text-input pe-what" ariaLabel="What is the problem" onSave={v => put({ problem: v })} /></label>

      <div className="pe-f"><span className="pe-k">PRIORITY</span>
        <div className="chip-row" role="group" aria-label="Priority">
          {PRIOS.map(k => <button key={k} type="button" className={'chip qs-prio is-' + k + ((s.priority ?? 'low') === k ? ' on' : '')} aria-pressed={(s.priority ?? 'low') === k} onClick={() => put({ priority: k })}>{PRIORITY_WORD[k]}</button>)}
        </div></div>

      <p className="sub pe-anchor-lede">Anchor it on the line — area, machine and program when it matters.</p>
      <div className="pe-row">
        <div className="pe-f"><span className="pe-k">AREA (LINE)</span>
          {/* PINNED ON A WALK, it is on that line's walk picture — it stays on its line (13 October audit: moved, it kept the old line's pin) */}
          {s.assetId ? <p className="pe-said">{lineName(s.workspaceId) === 'Not on a line' ? 'Pinned on the walk of a line no longer in use' : `${lineName(s.workspaceId)} — pinned on its walk`}</p> : <>
          <select className="text-input" value={s.workspaceId} aria-label="Which line" onChange={e => {
            const v = e.target.value;
            if (v !== NEW_LINE) { put({ workspaceId: v }); return; }
            const name = window.prompt('The new line’s name')?.trim();
            if (name) void addLineToFactory(name).then(w => put({ workspaceId: w.id }));   /* a new line goes into Your factory */
          }}>
            {lines.map(w => <option key={w.id} value={w.id}>{w.name}</option>)}
            {/* the line it is on, archived since — named, never shown as another line */}
            {!lines.some(w => w.id === s.workspaceId) && <option value={s.workspaceId}>{lineName(s.workspaceId)}</option>}
            <option value={NEW_LINE}>A new line…</option>
          </select>
          {/* A LINE'S NAME IS PUT RIGHT ON ITS OWN PAGE (FLOW-AUDIT #20, journey (b): "Rename this line" here was a third
              way to rename a line, after Your factory and Edit the line, and read as changing this problem's line). It was
              here because a wrong name could be put right nowhere else (12 October: "I may make a mistake and assign
              something to the wrong name"); the line's page does that now, Edit the line, for every problem and tool on it. */}
          {lines.some(w => w.id === s.workspaceId) && (
            <button type="button" className="linkish pe-rename" onClick={() => nav(`/lines/${encodeURIComponent(s.workspaceId)}`)}>Rename {lineName(s.workspaceId)} on its page ›</button>
          )}</>}</div>
      </div>
      <div className="pe-f pe-wide"><span className="pe-k">MACHINE <i className="cw-f-opt">asset on the line</i></span>
        {frame
          ? <p className="pe-said">{frame.name} — pinned on the walk <button type="button" className="linkish" onClick={onWalk}>See it on the walk ›</button></p>
          : <>
            {machines.length > 0 && <div className="chip-row" role="group" aria-label="Which machine">
              {machines.map(m => <button key={m} type="button" className={'chip' + (machine.trim().toLowerCase() === m.toLowerCase() ? ' on' : '')} aria-pressed={machine.trim().toLowerCase() === m.toLowerCase()}
                onClick={() => put({ targetAsset: machine.trim().toLowerCase() === m.toLowerCase() ? undefined : m })}>{m}</button>)}
            </div>}
            <DraftText value={typed ? s.targetAsset ?? '' : ''} placeholder={machines.length ? 'Another machine…' : 'Which machine?'} className="text-input pe-mach" max={80} ariaLabel="Another machine"
              onSave={v => put({ targetAsset: v.trim() || undefined })} />
          </>}
      </div>
      {/* THE PROGRAM IT IS ABOUT, AND THE PRODUCTS IT AFFECTS (PROBLEM_PROGRAM.sql — Rowland, 4 November: "link a problem to the program ... pick which
          products it actually affects ... a program that does three products, but that product is a little bit different"). Neither picked = about the
          line; a program alone = all of its products; products picked = only those. It is on the Problems report and cards, and under the program on the
          Programs report, with its pictures. */}
      {linePrograms.length > 0 && (() => {
        const prog = linePrograms.find(p => p.id === s.programId);
        const offered = prog ? prog.products : linePrograms.flatMap(p => p.products).filter((x, i, a) => a.findIndex(y => y.toLowerCase() === x.toLowerCase()) === i);
        const picked = s.products ?? [];
        const has = (x: string) => picked.some(y => y.toLowerCase() === x.toLowerCase());
        const toggle = (x: string) => { const next = has(x) ? picked.filter(y => y.toLowerCase() !== x.toLowerCase()) : [...picked, x]; put({ products: next.length ? next : undefined }); };
        return (
          <>
            <div className="pe-f pe-wide"><span className="pe-k">PROGRAM <i className="cw-f-opt">if the fault is on a program — leave it off when it is about the whole line</i></span>
              <div className="chip-row" role="group" aria-label="Which program">
                {linePrograms.map(p => (
                  <button key={p.id} type="button" className={'chip' + (s.programId === p.id ? ' on' : '')} aria-pressed={s.programId === p.id}
                    onClick={() => put(s.programId === p.id ? { programId: undefined, products: undefined } : { programId: p.id, products: undefined })}>{p.what}</button>
                ))}
              </div>
              <button type="button" className="linkish btn-sm" onClick={() => nav(`/programs?line=${encodeURIComponent(s.workspaceId)}`)}>
                Every program on {lineName(s.workspaceId)} ›
              </button>
            </div>
            {(offered.length > 0 || picked.length > 0) && (
              <div className="pe-f pe-wide"><span className="pe-k">PRODUCTS IT AFFECTS <i className="cw-f-opt">{prog ? `none picked = every product ${prog.what} makes` : 'none picked = all of them'}</i></span>
                <div className="chip-row" role="group" aria-label="Which products">
                  {[...offered, ...picked.filter(x => !offered.some(o => o.toLowerCase() === x.toLowerCase()))].map(x => (
                    <button key={x} type="button" className={'chip' + (has(x) ? ' on' : '')} aria-pressed={has(x)} onClick={() => toggle(x)}>{x}</button>
                  ))}
                </div>
              </div>
            )}
          </>
        );
      })()}
      <label className="pe-f pe-wide"><span className="pe-k">PROJECT <i className="cw-f-opt">if it is for one</i></span>
        <select className="text-input" value={s.projectId ?? ''} aria-label="Which project" onChange={e => put({ projectId: e.target.value || undefined })}>
          <option value="">No project</option>
          {projects.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
          {s.projectId && !projects.some(p => p.id === s.projectId) && <option value={s.projectId}>{jobName(s.projectId) ?? 'A project no longer here'}</option>}
        </select></label>

      <div className="pe-f pe-wide"><span className="pe-k">PHOTOS <i className="cw-f-opt">tap one to mark it</i></span>
        <Evidence media={s.media ?? []} kind="found" onView={onView} onAdd={async refs => put(cur => ({ media: [...(cur.media ?? []), ...refs] }))} />
      </div>

      {/* WHICH OF THE EIGHT WASTES IT IS (FC-005, the waste walk) — the class; the size and the cost are the three boxes below */}
      <WasteChips value={s.waste} onPick={v => put({ waste: v })} />
      {/* WHAT IT COSTS THE LINE while it is open — one number asked, the money one output beside it; a missing line input
          named, nothing blocked (CLAUDE.md, 24 October; knowledge/specs/FC-154-problem-cost.md) */}
      <label className="pe-f pe-wide"><span className="pe-k">MINUTES A DAY IT COSTS THE LINE <i className="cw-f-opt">a stop, slow running, a workaround — while it is open</i></span>
        <DraftText value={s.minutesPerDay != null ? String(s.minutesPerDay) : ''} placeholder="e.g. 20" className="text-input pe-cost-in" max={6} ariaLabel="Minutes a day it costs the line"
          onSave={v => { const n = Number(v.trim().replace(',', '.')); put({ minutesPerDay: v.trim() && Number.isFinite(n) && n >= 0 && n <= 1440 ? n : undefined }); }} /></label>
      {/* part 2 — the rejects it causes (at the line's materials a pack) and the product it holds (money tied up) */}
      <div className="pe-row">
        <label className="pe-f"><span className="pe-k">REJECTS A DAY BECAUSE OF IT <i className="cw-f-opt">packs thrown away</i></span>
          <DraftText value={s.rejectsPerDay != null ? String(s.rejectsPerDay) : ''} placeholder="e.g. 300" className="text-input pe-cost-in" max={9} ariaLabel="Rejects a day because of it"
            onSave={v => { const n = Number(v.trim().replace(/,/g, '')); put({ rejectsPerDay: v.trim() && Number.isFinite(n) && n >= 0 && n <= 10_000_000 ? n : undefined }); }} /></label>
        <label className="pe-f"><span className="pe-k">PACKS ON HOLD BECAUSE OF IT <i className="cw-f-opt">now</i></span>
          <DraftText value={s.heldPacks != null ? String(s.heldPacks) : ''} placeholder="e.g. 1200" className="text-input pe-cost-in" max={10} ariaLabel="Packs on hold because of it"
            onSave={v => { const n = Number(v.trim().replace(/,/g, '')); put({ heldPacks: v.trim() && Number.isFinite(n) && n >= 0 && n <= 100_000_000 ? n : undefined }); }} /></label>
      </div>
      <p className="pe-cost">{cost ? cost.words : 'Say the minutes, the rejects or the packs on hold to see what it costs — labour for the minutes, and the packs and contribution lost where it stops the line; the rejects at the line’s materials a pack; the product held as money tied up.'}</p>
      {/* NO HOURLY RATE ON THE LINE: said where it is typed, one tap (Rowland, 4 November: "nowhere for me to put the hourly rate in") */}
      {cost?.missing.includes('wage') && lines.some(w => w.id === s.workspaceId) && (
        <button type="button" className="btn btn-sm pe-rate" onClick={() => nav(`/lines/${encodeURIComponent(s.workspaceId)}?view=setup`)}>Add the hourly rate on {lineName(s.workspaceId)} ›</button>
      )}



      <p className="pe-q" aria-hidden>What needs doing</p>
      <label className="pe-f pe-wide"><span className="pe-k">WHAT WE WILL DO</span>
        <DraftArea value={s.proposedSolution ?? ''} rows={2} placeholder="The plan — what will put it right" className="text-input" ariaLabel="What we will do" onSave={v => put({ proposedSolution: v || undefined })} /></label>
      <div className="pe-row">
        <label className="pe-f"><span className="pe-k">WHOSE</span>
          <DraftText value={s.owner ?? ''} placeholder="Whose is it?" className="text-input" max={60} ariaLabel="Whose is it" onSave={v => put({ owner: v.trim() || undefined })} /></label>
        <label className="pe-f"><span className="pe-k">DUE</span>
          <DateInput className="text-input" value={dueToInput(s.dueAt)} aria-label="Due date" onCommit={v => put({ dueAt: dueFromInput(v) })} /></label>
      </div>
      {/* WHAT IT WAITS FOR AND WHAT IT HOLDS UP — the same links the line's Gantt draws (line/actions/depends) */}
      <DependsBlock id={s.id} />
      {/* THE TOOL RECORDS IT WAS RAISED FROM OR IS LINKED TO — each a door back to the record (docs/TOOL-PROBLEMS.md) */}
      <ActionSources sources={s.sources} />
      <CreateAction sources={[problemActionSource(s),...(s.sources ?? [])]} context={{workspaceId:s.workspaceId,projectId:s.projectId,machine:s.targetAsset,reason:s.problem,tools:s.tools}} canEdit={edit} />
      <ActionsFromSource source={problemActionSource(s)} />
      <ToolLinksBlock p={s} edit={edit} />
      {/* ITS ROOT CAUSE — a problem seen on the floor made the head of a fish on its line's 6M job (FLOW-AUDIT #13) */}
      {rootOf
        ? <p className="pe-said pe-root">Taken to 6M on {rootOf.job} — <button type="button" className="linkish" onClick={() => nav(`/project/${rootOf.jobId}/fishbone?${rootOf.line ? `line=${encodeURIComponent(rootOf.line)}&` : ''}problem=${encodeURIComponent(s.caseId ?? '')}`)}>its fishbone ›</button></p>
        : s.status !== 'closed' && (
          <div className="pe-f pe-wide pe-root"><span className="pe-k">ITS ROOT CAUSE <i className="cw-f-opt">when it keeps coming back</i></span>
            {roots.length > 0
              ? <div className="qsl-x-acts">{roots.map(j => <button key={j.id} type="button" className="btn" onClick={() => onRoot(j)}>Find the root cause{roots.length > 1 ? ` on ${j.name}` : ''} ›</button>)}</div>
              : sixm.length > 0
                ? <p className="sub pe-said">{sixm[0].name} finds root causes on {lineName(s.workspaceId)} — its team can take it there.</p>
                : <p className="sub pe-said">No 6M project on {lineName(s.workspaceId)} yet.{onStart && <> <button type="button" className="linkish" disabled={starting} onClick={onStart}>Start one to find its root cause ›</button></>}</p>}
          </div>
        )}
      <p className="pe-q" aria-hidden>Did it work</p>
      <div className="pe-f"><span className="pe-k">WHERE IT STANDS</span>
        <div className="chip-row" role="group" aria-label="Where it stands">
          {(['open', 'in_progress', 'closed'] as SnagStatus[]).map(k => <button key={k} type="button" className={'chip' + (s.status === k ? ' on' : '')} aria-pressed={s.status === k} onClick={() => setStatus(k)}>{SNAG_STATUS_META[k].label}</button>)}
        </div></div>
      {closing && (
        <form className="pe-f pe-wide pe-close" role="group" aria-label="Close it" onSubmit={e => { e.preventDefault(); close(); }}>
          <span className="pe-k">WHAT SHOWS IT IS FIXED? <i className="cw-f-opt">if something does — a day, a count, a photo</i></span>
          {lastStep && <p className="sub pe-close-last">Its last step, {dayOf(lastStep.at)}: {lastStep.did}{lastStep.result ? ` → ${lastStep.result}` : ''}</p>}
          <input className="text-input" value={proof} maxLength={240} autoFocus placeholder="e.g. A full shift on 2kg film with no jam" aria-label="What shows it is fixed" onChange={e => setProof(e.target.value)} />
          <div className="qsl-x-acts">
            <button type="submit" className="btn btn-primary">Close it</button>
            <button type="button" className="btn btn-ghost" onClick={() => { setClosing(false); setProof(''); }}>Not yet</button>
          </div>
        </form>
      )}

      <Journey s={s} put={put} />

      <div className="qsl-x-acts">
        {/* SAVE — every box is kept as it is left; this keeps the one being typed in and closes the problem, saying so */}
        <button type="button" className="btn btn-primary pe-save" onClick={() => { (document.activeElement as HTMLElement | null)?.blur(); window.setTimeout(onSave, 60); }}>Save</button>
        {saved && <span className="pe-saved" role="status">Saved</span>}
        <button type="button" className="btn" disabled={!!busy} onClick={onCard}><Icon name="document" size="1.05em" />{busy === 'cards' ? 'Making…' : 'Report card (PDF)'}</button>
        <button type="button" className="btn btn-ghost qsl-del" onClick={onDelete}>Delete</button>
      </div>
    </div>
  );
}

/** ITS JOURNEY — on a day, what we did and what came of it; oldest first. */
function Journey({ s, put }: { s: Snag; put: (p: SnagChange) => void }) {
  const steps = [...(s.journey ?? [])].sort((a, b) => a.at - b.at);
  const [day, setDay] = useState(todayInput());
  const [did, setDid] = useState('');
  const [result, setResult] = useState('');
  const add = () => {
    if (!did.trim()) return;
    const step = { id: uid(), at: dueFromInput(day) ?? Date.now(), did: did.trim(), ...(result.trim() ? { result: result.trim() } : {}) };
    put(cur => ({ journey: [...(cur.journey ?? []), step] }));
    setDid(''); setResult(''); setDay(todayInput());
  };
  const change = (id: string, p: Partial<NonNullable<Snag['journey']>[number]>) => put(cur => ({ journey: (cur.journey ?? []).map(j => (j.id === id ? { ...j, ...p } : j)) }));
  return (
    <div className="pe-f pe-wide pj">
      <span className="pe-k">THE JOURNEY <i className="cw-f-opt">on a day, what we did and what came of it</i></span>
      {steps.length > 0
        ? <ol className="pj-steps">{steps.map(j => (
          <li key={j.id} className="pj-step">
            <DateInput className="text-input pj-day" value={dueToInput(j.at)} aria-label="The day it was done" onCommit={v => change(j.id, { at: dueFromInput(v) ?? j.at })} />
            <DraftText value={j.did} className="text-input pj-did" max={240} ariaLabel="What we did" onSave={v => { if (v.trim()) change(j.id, { did: v.trim() }); }} />
            <DraftText value={j.result ?? ''} placeholder="What came of it" className="text-input pj-res" max={240} ariaLabel="What came of it" onSave={v => change(j.id, { result: v.trim() || undefined })} />
            <button type="button" className="pj-x" aria-label={`Take off the step: ${j.did}`} onClick={() => put(cur => ({ journey: (cur.journey ?? []).filter(x => x.id !== j.id) }))}><Icon name="close" size="1em" /></button>
          </li>
        ))}</ol>
        : <p className="sub pj-none">Nothing done yet — add the first step when something is done.</p>}
      <form className="pj-step pj-add" onSubmit={e => { e.preventDefault(); add(); }}>
        <DateInput className="text-input pj-day" value={day} aria-label="The day of the new step" onCommit={v => setDay(v || todayInput())} />
        <input className="text-input pj-did" value={did} placeholder="What we did" maxLength={240} onChange={e => setDid(e.target.value)} aria-label="What we did — the new step" />
        <input className="text-input pj-res" value={result} placeholder="What came of it (if known)" maxLength={240} onChange={e => setResult(e.target.value)} aria-label="What came of it — the new step" />
        <button type="submit" className="btn" disabled={!did.trim()}>Add the step</button>
      </form>
    </div>
  );
}

/** WHOSE AND BY WHEN, FOR EVERY TICKED PROBLEM — a box left empty changes nothing. */
function SetSheet({ snags, onClose, onDone }: { snags: Snag[]; onClose: () => void; onDone: () => void }) {
  const [who, setWho] = useState('');
  const [due, setDue] = useState('');
  const n = snags.length;
  const save = async () => {
    const before = snags.map(s => ({ ...s }));
    for (const s of snags) await patchSnag(s.id, { ...(who.trim() ? { owner: who.trim() } : {}), ...(due ? { dueAt: dueFromInput(due) } : {}) });
    offerUndo(`${n} problem${n === 1 ? '' : 's'} changed`, async () => { for (const s of before) await patchSnag(s.id, { owner: s.owner, dueAt: s.dueAt }); });
    onDone();
  };
  return (
    <Sheet open onClose={onClose} title={`Whose and by when — ${n} problem${n === 1 ? '' : 's'}`}>
      <div className="qs">
        <label className="cw-f cw-f-wide"><span>WHOSE</span>
          <input className="text-input" value={who} placeholder="Leave empty to keep each one's" onChange={e => setWho(e.target.value)} /></label>
        <label className="cw-f cw-f-wide"><span>DUE</span>
          <input className="text-input" type="date" value={due} onChange={e => setDue(e.target.value)} /></label>
        <div className="ax-foot">
          <span style={{ flex: 1 }} />
          <button type="button" className="btn" onClick={onClose}>Cancel</button>
          <button type="button" className="btn btn-primary" disabled={!who.trim() && !due} onClick={() => void save()}>Change {n}</button>
        </div>
      </div>
    </Sheet>
  );
}
