import { LunaGlobe } from '../colleague/LunaGlobe';
import { FactoryLineChoice } from './FactoryLineChoice';
import { RecordReturnContext, useRecordReturn } from './recordProjectReturn';
import { ActionRecordHost } from './ActionRecord';
/* ONE FRAME. Rowland, 5 October: "too many doors opening… what's home is
 * home, really home, or the project home? it's just messy."
 *
 * Every signed-in screen sits inside this: a slim top bar (the mark, which job
 * you are in, search, you) and a left rail that IS the structure — Control
 * room → this job → its gates or lenses → its work → its lines → paper. The
 * rail replaces the spine (ui/Crumbs, gone), all five rows of pill tabs
 * (ui/Peers' projectPeers, methodPeers and studyPeers, gone) and the header
 * buttons every screen carried (Notes, Reports, Pareto, the gear).
 * You always see where you are and everything one step either side; "back"
 * is a glance left. On a phone the rail folds into a bar at the foot — Control
 * room, this job, the gate you are in, Fixes, More; off a job, Control room,
 * Problems, Lines, More — and More opens the whole rail as a sheet.
 *
 * What the rail holds, and which line is on, is worked out in ui/rail.ts
 * (pure, tested). The counts on its lines are lib/useStanding's and
 * lib/useMethodCounts' — the same numbers the customer report prints.
 *
 * Every URL is unchanged. The frame reads the route; it never owns one.
 */
import { PRODUCT } from '../lib/product';
import { inToolWorkspace } from '../lib/toolWorkspace';
import { isMethodAnswer } from '../lib/methodSheet';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useTabsSlot } from './tabsSlot';
import { LinePlacePanel } from '../line/LinePlacePanel';
import type { Route } from '../state/useRoute';
import { nav, useHash } from '../state/useRoute';
import type { Project, Workspace } from '../types';
import { useProjects } from '../lib/useProjects';
import { usePaceLines } from '../lib/usePaceLines';
import { useStanding } from '../lib/useStanding';
import { useMethodCounts } from '../lib/useMethodCounts';
import { useWsChain } from '../lib/useTrail';
import { planModel, type PlanModel } from '../lib/planModel';
import { methodOfProject } from '../lib/methods';
import { getStandard, getStudy, loadPaceLines, listTestItems, listTests, onDataChange } from '../db';
import { PROJECT_KEY, inProject } from '../lib/inProject';
import { gateOf, live } from '../lib/testing';
import { useTesting } from '../lib/useTesting';
import { usePrograms } from '../lib/usePrograms';
import { machineRecord } from '../lib/machineRecord';
import { todayISO } from '../lib/weeks';
import { Icon } from './Icon';
import { LunaSlot } from '../colleague/LunaHost';
import { LunaChanged } from '../colleague/LunaChanged';
import { LunaTalk } from '../colleague/LunaTalk';
import { CaseBar } from '../colleague/CaseFile';
import { deskWide, lunaPanel, setLunaPanel, talkToLuna, useLunaPanel } from '../colleague/lunaPanel';
import { useAiMode } from '../colleague/aiMode';
import { isEnvRoute } from '../colleague/environment';
/* Luna's home says when the cloud refused work or a file is too big, as the Story and the Lines page do — it is the first page now, and
   trouble with the backup must never be silent (found by the two-device sync, 12 November). Nothing is drawn when all is well. */
import { CloudPanel } from '../cloud/CloudPanel';
import { EverythingHost } from './Everything';
import { LogoMark } from './Logo';
import { openAccount } from './everythingPlaces';
import { SyncChip } from './SyncChip';
import { Sheet, SheetRow } from './Sheet';
import { openSearch } from './JumpTo';
import { ReportsSheet } from './ReportsSheet';
import { ScopeTabs } from './ScopeTabs';
import { ControlRoomReports } from './ControlRoomReports';
import { QuickSnagHost, openQuickSnag, useCanTakeProblem } from '../snag/QuickSnag';
import { ContextBar } from './ContextBar';
import { areaFromQuery, areaHref, areaTitle } from '../lib/areas';
import { ProblemPanelHost } from '../snag/ProblemPanel';
import { StartVisitHost } from './StartVisit';
import { notePlace } from '../lib/recentPlaces';
import { LineReports } from './ControlRoomReports';
import { scopeOf, type Scope } from '../lib/scope';
import { toolByKey } from '../catalogue/registry';
import { listAllSnags, allPaceLines } from '../db';
import { useFactoryLines, useFactoryLinesRead } from '../lib/useFactoryLines';
import {
  hereOf, hereIn, factoryGroups, lineGroups, projectGroups, menuGroups, menuBar, scopeTabs, factoryTabs, areaTabs, FACTORY_PAGES, OFF_THE_MENU_NAME, STUDY_SCREENS, lineHref,
  type RailGroup, type RailLine, type RailLineOf, type RailMachine, type SquareState, type Count,
} from './rail';

/** Which job a route is under. Every `/project/:id/…` route carries the job
 *  as its `id`; a study's screens (`/w/:ws/…`) reach it through the chain the
 *  workspace hangs off; the 6M customer report names it in its query. Read off
 *  the route's shape rather than a list of names, so a screen added under
 *  /project/:id later sits in the frame without being registered here. */
function projectOf(route: Route, chainProject?: string): string | undefined {
  /* a production line's own page is the line's, never a job's — no project needed */
  if (route.name === 'lineHome' || route.name === 'lineReport' || route.name === 'lineMachine' || route.name === 'factory' || route.name === 'factoryMachines' || route.name === 'linePrograms') return undefined;
  if (route.wsId) return chainProject;
  /* 6M opened as a TOOL (src/tools/sixm) sits in its line, never in a project's frame — its address carries the 6M, not a project to wear */
  if (route.name === 'sixmTool') return undefined;
  if (route.name === 'paceReport' || route.name === 'quickSnags') return route.query.get('project') ?? undefined;
  /* A TOOL'S PAGE INSIDE A PROJECT carries it (lib/inProject; docs/PROJECTS.md,
     P2): the rail's tools open with ?project=, and the page keeps the
     project's rail. Outside one, the control room's, as before. */
  if (TOOL_LISTS.has(route.name)) return route.query.get(PROJECT_KEY) ?? undefined;
  if (route.name === 'home' || route.name === 'room' || route.name === 'start' || route.name === 'projects' || route.name === 'share' || RECORDS.has(route.name)) return undefined;
  return route.id;
}

/** A tool's list — every use of it, on every line and project. */
const TOOL_LISTS = new Set<Route['name']>(['lineTools', 'studies', 'videos', 'talks', 'sixmList']);
/** A tool's record — a study, a video study, a talk — wears its own project. */
const RECORDS = new Set<Route['name']>(['study', 'videoStudy', 'talk']);

/** A RECORD WEARS ITS OWN PROJECT, OR NONE. A line standard or a line
 *  capacity on a line is the project's only when it is attached to one: a
 *  product on no project opened on a line that a project also uses wore that
 *  project's rail, and read as its (Rowland, 13 October). So does a study, a
 *  video study and a talk since 21 October (docs/PROJECTS.md, P2): made
 *  inside a project, it is the project's and opens in it. `undefined` while
 *  it is read; '' when it is on no project. */
function useRecordProject(kind: 'standard' | 'study' | 'sixm' | undefined, id?: string, balanceId?: string) {
  const key = kind && id ? [kind, id, balanceId].join(':') : '';
  const [got, setGot] = useState<{ key: string; id: string; kind: 'standard' | 'study' | 'sixm'; project: string; line?: string }>();
  useEffect(() => {
    let live = true;
    let sequence = 0;
    if (!kind || !id) return;
    const load = () => void (async () => {
      const current = ++sequence;
      const balance = kind === 'standard' && balanceId ? await getStudy(balanceId) : undefined;
      const timing = balance?.tool === 'balance' && balance.standardId === id && !balance.deletedAt ? balance : undefined;
      const r = timing ?? (kind === 'sixm'
        ? { projectId: '', workspaceId: (await loadPaceLines(id)).find(row => row.workspaceId)?.workspaceId }
        : await (kind === 'standard' ? getStandard(id) : getStudy(id)));
      if (live && current === sequence) setGot({ key, id: timing?.id ?? id, kind: timing ? 'study' : kind, project: r?.projectId ?? '', line: r?.workspaceId ?? undefined });
    })();
    load();
    const off = onDataChange(load);
    return () => { live = false; off(); };
  }, [kind, id, key, balanceId]);
  return key && got?.key === key ? got : undefined;
}

export function Frame({ route, children }: { route: Route; children: ReactNode }) {
  const { projects, archived, loading } = useProjects();
  const chain = useWsChain(route.wsId);
  const { lines, read: linesRead } = useFactoryLinesRead();
  const product = route.name === 'lineStandards' ? route.id : route.name === 'standard' ? route.lineId : undefined;
  const record = product ? 'standard' : route.name === 'sixmTool' && route.id ? 'sixm' : RECORDS.has(route.name) && route.id ? 'study' : undefined;
  const recordOf = useRecordProject(record, product ?? route.id, product && route.query.get('at') === 'work' ? route.query.get('study') ?? undefined : undefined);
  /* a record: its own project or none; a line's list of its products: the
     project it was opened in, or none */
  const projectIdOf = record ? recordOf?.project || undefined
    : route.name === 'lineStandards' ? route.query.get(PROJECT_KEY) ?? undefined
      : projectOf(route, chain?.projectId);
  /* An archived job still opens (from the archive), and still wears its rail. */
  const projectOfRecord = projectIdOf ? (projects.find(p => p.id === projectIdOf) ?? archived.find(p => p.id === projectIdOf)) : undefined;
  /* …but a RECORD (a study, a product's tool) that sits on a live line wears the LINE's frame even when the project it
     was made in is archived — Rowland, 30 October: opening a test's proving study "takes me to the old UI, an archived
     section ... I just want the test". A project's own pages (and a record on no line) keep the project's rail. */
  const onLiveLine = !!record && !!projectOfRecord?.archivedAt && !!recordOf?.line;
  const projectId = onLiveLine ? undefined : projectIdOf;
  const project = onLiveLine ? undefined : projectOfRecord;
  /* THE SCOPE (lib/scope; docs/STRUCTURE.md §5): the factory, a line or a project — or Home */
  const naturalScope: Scope = scopeOf(route, { projectId: project ? projectId : undefined, lineId: recordOf?.line });
  const toolWorkspace = inToolWorkspace(route);
  const recordReturn = useRecordReturn(toolWorkspace ? undefined : project, recordOf?.kind === 'sixm' ? undefined : recordOf?.kind, recordOf?.id, recordOf?.line, lines.find(l => l.id === recordOf?.line)?.name);
  const registerLine = route.name === 'quickSnags' ? route.query.get('line') : undefined;
  const scope: Scope = toolWorkspace ? { kind: 'factory' } : naturalScope;
  const jobHere = useHere(route, project);
  const here = toolWorkspace ? 'tools' : scope.kind === 'project' ? (hereIn(route, 'project') === 'tools' ? 'tools' : jobHere) : hereIn(route, scope.kind);
  /* on a tool's own page, its name after the page in the bar */
  const tool = here === 'tools' ? toolByKey(hereOf(route)) : undefined;
  const toolName = tool?.label;
  /* on one of its records, the tool's name goes back to its list in the scope */
  const toolTo = tool && route.id
    ? scope.kind === 'project' ? inProject(tool.to, scope.projectId) : scope.kind === 'line' ? `${tool.to}?line=${encodeURIComponent(scope.wsId)}` : tool.to
    : undefined;
  const reading = (projectId && !project && (loading || (route.wsId && chain === null))) || (record && recordOf === undefined);

  /* LUNA BESIDE THE PAGE (docs/LUNA-WORKSPACE.md W2): her panel, open or put away to a bar on a phone — never on #/ai, where she is the
     page; never with AI Mode off. Closed, the frame is exactly as before. */
  const panel = useLunaPanel();
  const aiOn = useAiMode();
  /* THE ENVIRONMENT (docs/LUNAR-ENVIRONMENT.md): at the front of Faultline, with AI Mode on, Luna is the page — no menu, no tabs, a thin
     bar (☰ chats drawer, Settings, you); Factory tools can be opened from a project or record search */
  const env = isEnvRoute(route, aiOn);
  // Destination screens render their own content. Keep the Luna menu and Back available there.
  const lunaNav = env || (aiOn && ['aiWalks','aiReports','aiContacts','tools','clients','visit','dataConnections'].includes(route.name));
  // The briefing shares Luna’s navigation but its main area contains the briefing, so replies need a panel.
  const scrollablePage = lunaNav && (!env || route.name === 'aiDashboards');
  const lunaHere = aiOn && panel !== 'closed' && (!env || route.name === 'today');
  /* on a phone, going to another page while Luna fills the screen brings the page to the front, Luna a bar at the foot — the person
     went there to see it (the floor: one thing at a time) */
  const pageHash = useHash();
  const firstHash = useRef(pageHash);
  useEffect(() => {
    if (pageHash === firstHash.current) return;
    firstHash.current = pageHash;
    if (lunaPanel() === 'open' && !deskWide()) setLunaPanel('min');
  }, [pageHash]);
  return (
    <RecordReturnContext.Provider value={recordReturn}><div className={'nv' + (lunaNav ? ' is-env' : '') + (lunaHere ? ` has-luna is-luna-${panel}` : '') + (!env && scope.kind === 'line' ? ' has-place' : '')}>
      <ScopeFrame destinationsReady={linesRead && !loading} env={lunaNav} clientScope={naturalScope} workspace={toolWorkspace ? 'Tools' : route.name === 'allActions' ? 'Actions' : undefined} scope={scope} project={project} projects={projects} lines={lines} here={env ? 'luna' : here} toolName={toolName} toolTo={toolTo} toolId={tool?.id} wsId={route.wsId} reading={!!reading} area={areaCrumbs(route)} />
      <main className={scrollablePage ? 'nv-main nv-work-page' : 'nv-main'}>{env && <CloudPanel />}{lunaHere && <CaseBar scope={scope} />}{lunaHere && <LunaChanged route={route} />}{children}</main>
      {lunaHere && (
        <aside className={'luna-panel is-' + panel} aria-label="Luna" data-luna-panel={panel}>
          <LunaSlot kind="panel" className="luna-slot-panel" />
          {panel === 'min' && (
            <button type="button" className="luna-min" data-luna-min onClick={talkToLuna} aria-label="Talk to Luna">
              <LunaGlobe className="luna-min-orb" /><span className="luna-min-s">tap to talk</span>
            </button>
          )}
        </aside>
      )}
      {/* THE VOICE LENS'S DOOR on every page (10 December, colleague/LunaTalk) — Talk, while Luna is put away */}
      <LunaTalk hidden={env} />
      <ActionRecordHost />
      <FactoryLineChoice />
      <QuickSnagHost wsId={route.wsId ?? registerLine ?? (scope.kind === 'line' ? scope.wsId : undefined)} projectId={scope.kind === 'project' ? projectId : ''} />
      <ProblemPanelHost />
      {/* START A VISIT (docs/CONSULTANT-WORKSPACE.md C3) — one sheet, opened from the home, the client menu and the Story */}
      <StartVisitHost />
      <EverythingHost />
    </div></RecordReturnContext.Provider>
  );
}

/** AN AREA'S PAGE OR ITS REPORT (9 November, lib/areas) — Factory › Hull › Packing hall [› Area report]. */
function areaCrumbs(route: Route): { name: string; to: string; report: boolean; view: 'overview' | 'tools' | 'reports' } | undefined {
  if (route.name !== 'area' && route.name !== 'areaReport') return undefined;
  const a = areaFromQuery(route.query);
  const v = route.query.get('view');
  const view = route.name === 'areaReport' || v === 'reports' ? 'reports' : v === 'tools' ? 'tools' : 'overview';
  return a ? { name: areaTitle(a), to: areaHref(a), report: route.name === 'areaReport', view } : undefined;
}

/** THE CONTEXT BAR AND THE SCOPE'S RAIL — one of three, by the scope (docs/STRUCTURE.md §5.2). */
function ScopeFrame({ destinationsReady, scope, project, projects, lines, here, toolName, toolTo, toolId, wsId, reading, area, env, workspace, clientScope }: {
  destinationsReady: boolean; env?: boolean; workspace?: 'Tools' | 'Actions'; clientScope?: Scope;
  scope: Scope; project?: Project; projects: Project[]; lines: Workspace[]; here: string; toolName?: string; toolTo?: string; toolId?: string; wsId?: string; reading: boolean;
  /** An area of the factory (lib/areas): its name in the bar in place of the tab's, and its report's after it. */
  area?: { name: string; to: string; report: boolean; view: 'overview' | 'tools' | 'reports' };
}) {
  const all = useMemo(() => (project && !projects.some(p => p.id === project.id) ? [...projects, project] : projects), [projects, project]);
  const [page, setPage] = useState<string | undefined>(undefined);
  /* a project's own lines, said in the context bar — "on Line 7 ›", one tap to the line (23 October) */
  const [onLines, setOnLines] = useState<{ label: string; to: string }[]>([]);
  const bar = (groups: RailGroup[]) => groups.flatMap(g => g.lines).find(l => l.on && l.key !== 'up')?.label;
  const said = (groups: RailGroup[]) => {
    setPage(bar(groups));
    setOnLines(groups.flatMap(g => g.lines).filter(l => l.sub && l.to?.startsWith('/lines/')).map(l => ({ label: l.label, to: l.to as string })));
  };
  /* WHERE YOU WERE (lib/recentPlaces, B5): a project's or a line's page, noted on this device for Home */
  const scopeName = scope.kind === 'project' ? project?.name : scope.kind === 'line' ? lines.find(l => l.id === scope.wsId)?.name : undefined;
  /* the factory's old lists light the Overview in the menu but are named for what they are in the bar */
  const shown = area?.name ?? (scope.kind === 'factory' ? OFF_THE_MENU_NAME[here] : undefined) ?? page;
  const placePage = toolName ?? shown;
  useEffect(() => {
    if (reading || !scopeName || (scope.kind !== 'project' && scope.kind !== 'line')) return;
    notePlace({ to: window.location.hash.slice(1) || '/', scope: scopeName, ...(placePage ? { page: placePage } : {}), kind: scope.kind, at: Date.now() });
  }, [reading, scopeName, placePage, scope.kind]);
  return (
    <>
      <ContextBar destinationsReady={destinationsReady} env={env} workspace={workspace} clientScope={clientScope} scope={scope} page={shown === workspace ? undefined : shown} tool={area?.report ? 'Area report' : toolName && toolName !== shown ? toolName : undefined} toolTo={area?.report ? undefined : toolTo} toolId={toolId} projects={all} lines={lines} projectId={scope.kind === 'project' ? project?.id : undefined}
        onLines={scope.kind === 'project' && !toolName ? onLines : undefined} />
      {!env && (reading ? <NavChrome groups={[]} bar={[]} />
        : scope.kind === 'project' && project ? <ProjectNav key={project.id} project={project} here={here} wsId={wsId} onPage={said} />
          : scope.kind === 'line' ? <><LineNav key={scope.wsId} wsId={scope.wsId} name={lines.find(l => l.id === scope.wsId)?.name ?? 'This line'} here={here} projects={projects} onPage={g => setPage(bar(g))} /> <LinePlacePanel wsId={scope.wsId} lines={lines} /></>
            : <FactoryNav projects={projects} here={here} area={area} onPage={g => setPage(bar(g))} />)}
    </>
  );
}

/** Which rail line is on. Mostly the route alone (ui/rail hereOf). Two
 *  kinds of page belong to a line the route cannot name by itself:
 *   - a record's own page (a step, a test, a fix, and its card) sits under
 *     the list it is on — a fix under Fixes, a step under its gate, a test
 *     under Commission — as the spine's step above it did;
 *   - the line standard is held by Hand over on a stage-gate job and by
 *     Lines on the others. */
function useHere(route: Route, project?: Project): string {
  const base = hereOf(route);
  const record = route.name === 'test' || route.name === 'trialCard' ? route.lineId : undefined;
  const [kind, setKind] = useState<{ id: string; key: string } | null>(null);
  useEffect(() => {
    let live = true;
    if (!record || !project) return;
    void listTests(project.id).then(rows => {
      const t = rows.find(x => x.id === record);
      if (!live || !t) return;
      setKind({ id: record, key: t.kind === 'fix' ? 'fixes' : t.kind === 'install' ? gateOf(t) : 'testing' });
    });
    return () => { live = false; };
  }, [record, project]);
  if (record) return kind?.id === record ? kind.key : base;
  if (route.name === 'standard' && project) return planModel(project) === 'commissioning' ? 'handover' : 'lines';
  return base;
}

/* ------------------------------------------------------------------------- */
/*  THE TOP BAR — the mark, which job, search, you                           */
/* ------------------------------------------------------------------------- */

/* ------------------------------------------------------------------------- */
/*  THE RAIL, A JOB'S — one component per method, so each reads only what    */
/*  its counts need                                                           */
/* ------------------------------------------------------------------------- */

/** What the notes asked to be raised and have not been yet — the count the
 *  Notes header button carried, now on its rail line. */
function useOpenNotes(projectId: string): number {
  const [n, setN] = useState(0);
  useEffect(() => {
    let live = true;
    const load = () => void listTestItems(projectId).then(rows => {
      if (live) setN(rows.filter(i => i.kind === 'note' && !isMethodAnswer(i.testId) && !i.deletedAt && i.doneAt == null).length);
    });
    load();
    const off = onDataChange(load);
    return () => { live = false; off(); };
  }, [projectId]);
  return n;
}

function ProjectNav({ project, here, wsId, onPage }: { project: Project; here: string; wsId?: string; onPage: (g: RailGroup[]) => void }) {
  const model = planModel(project);
  const { lines: own } = usePaceLines(project.id);
  /* each of the job's lines by the factory's name, opening the factory's
     line (ui/rail linesGroup; docs/FLOW-AUDIT.md #7) */
  const factory = useFactoryLines();
  const lines = own.map(l => ({ ...l, factoryName: factory.find(w => w.id === l.workspaceId)?.name }));
  const notes = useOpenNotes(project.id);
  const shared = { project, here, wsId, lines, notes, model, onPage };
  return model === 'commissioning' ? <GateNav {...shared} />
    : <MethodNav {...shared} method={model} />;
}

interface NavProps {
  project: Project; here: string; wsId?: string; model: PlanModel; notes: number;
  lines: RailLineOf[]; onPage: (g: RailGroup[]) => void;
}

function GateNav(p: NavProps) {
  const stand = useStanding(p.project.id);
  const machines = useRailMachines(p.project.id);
  const problem = (['install', 'setup', 'handover'] as const).reduce((n, k) => n + (stand.counts[k]?.problem ?? 0), 0);
  const groups = withJobStudy(projectGroups({ projectId: p.project.id, name: p.project.name, model: p.model, here: p.here, counts: stand.counts,
    late: stand.standing.late, problem, machines, notes: p.notes }), p.wsId, p.here);
  return <NavChrome groups={groups} project={p.project} model={p.model} kind="project" onPage={p.onPage} />;
}

/** A stage-gate job's machines for the rail, each with its square — read by
 *  lib/machineRecord, the reading the machine's own page makes. */
function useRailMachines(projectId: string): RailMachine[] {
  const tt = useTesting(projectId);
  const progs = usePrograms(projectId);
  return useMemo(() => {
    if (tt.loading || progs.loading) return [];
    const today = todayISO();
    return live(tt.assets).sort((a, b) => a.sort - b.sort).map(a => {
      const m = machineRecord(a, { tests: tt.tests, items: tt.items, programs: progs.programs, today });
      const late = m.gates.reduce((n, g) => n + g.lines.filter(l => l.tone === 'late' || l.tone === 'failed').length, 0) + (m.arrivalLate ? 1 : 0);
      const state: SquareState = late > 0 ? 'r' : m.gates.some(g => g.tone === 'problem') ? 'a'
        : m.at.startsWith('Handed over') ? 'g' : m.gates.some(g => g.tone === 'going' || g.tone === 'done') ? 'w' : 'n';
      const open = m.gates.reduce((n, g) => n + g.lines.filter(l => l.tone !== 'done').length, 0);
      return { id: a.id, name: a.name, state, ...(open ? { open } : {}), ...(late ? { late } : {}) };
    });
  }, [tt.loading, progs.loading, tt.assets, tt.tests, tt.items, progs.programs]);
}

function MethodNav(p: NavProps & { method: 'board' | 'tree' }) {
  const method = methodOfProject(p.project);
  const counts = useMethodCounts(p.project.id);
  /* The job's square is red for anything late on it — its board's actions
     and what it waits on — the count its header and the control room say. */
  const late = (counts.board?.late ?? 0) + (counts.materials?.late ?? 0) + (counts.checks?.late ?? 0);
  const groups = withJobStudy(projectGroups({ projectId: p.project.id, name: p.project.name, model: p.method, here: p.here, counts, late,
    lines: p.lines, notes: p.notes, tools: { pareto: !!p.project.pareto, tree: p.method !== 'tree' && !!p.project.leverTree }, wsId: p.wsId,
    programKey: p.project.programKey,
    ...(method ? { method } : {}) }), p.wsId, p.here);
  return <NavChrome groups={groups} project={p.project} model={p.model} kind="project" onPage={p.onPage} />;
}

/** Inside a line study the project wears, where it sits is lit: its line on a 6M or tree project
 *  (projectGroups lights it); the Plan on a stage gate, which films its new line from Install, a gate
 *  of the Plan. The study's four screens are its own tabs since B6 (docs/STRUCTURE.md D8). */
function withJobStudy(groups: RailGroup[], wsId: string | undefined, here: string): RailGroup[] {
  if (!wsId || !STUDY_SCREENS.has(here) || groups.some(g => g.lines.some(l => l.on))) return groups;
  return groups.map(g => ({ ...g, lines: g.lines.map(l => (l.key === 'plan' ? { ...l, on: true } : l)) }));
}

/* ------------------------------------------------------------------------- */
/*  THE RAIL, A LINE'S                                                       */
/* ------------------------------------------------------------------------- */

/** A line's open problems — its rail's count, said the way the register says them. */
function useLineProblems(wsId: string): Count {
  const [c, setC] = useState<Count>({ n: 0, late: 0 });
  useEffect(() => {
    let live = true;
    const load = () => void listAllSnags().then(all => {
      const now = Date.now();
      const mine = all.filter(s => s.workspaceId === wsId && !s.deletedAt && !s.archivedAt && s.status !== 'closed');
      if (live) setC({ n: mine.length, late: mine.filter(s => s.dueAt != null && s.dueAt < now).length });
    });
    load();
    const off = onDataChange(load);
    return () => { live = false; off(); };
  }, [wsId]);
  return c;
}

function LineNav({ wsId, name, here, projects, onPage }: { wsId: string; name: string; here: string; projects: Project[]; onPage: (g: RailGroup[]) => void }) {
  const problems = useLineProblems(wsId);
  const onLine = useProjectsOnLine(wsId, projects);
  const groups = lineGroups(wsId, here, { problems, projects: onLine }).map(g => ({
    ...g,
    /* inside the line's study — its first log, Stops timed — Logs is lit; its four screens are the log's tabs (B6) */
    lines: g.lines.map(l => (l.key === 'logs' && (STUDY_SCREENS.has(here) || here === 'logs') ? { ...l, on: true } : l)),
  }));
  return <NavChrome groups={groups} kind="line" line={{ id: wsId, name }} onPage={onPage} />;
}


/** How many running projects are on the line — its Projects page's count. */
function useProjectsOnLine(wsId: string, projects: Project[]): number {
  const [n, setN] = useState(0);
  const key = projects.map(p => p.id).join(',');
  useEffect(() => {
    let live = true;
    const load = () => void allPaceLines().then(rows => {
      const ids = new Set(rows.filter(l => !l.deletedAt && l.workspaceId === wsId).map(l => l.projectId));
      if (live) setN(projects.filter(p => ids.has(p.id)).length);
    });
    load();
    const off = onDataChange(load);
    return () => { live = false; off(); };
  }, [wsId, key]); // eslint-disable-line react-hooks/exhaustive-deps
  return n;
}

/* ------------------------------------------------------------------------- */
/*  THE RAIL, THE FACTORY'S                                                  */
/* ------------------------------------------------------------------------- */

/** THE FACTORY'S PAGES — every line and project at once (docs/STRUCTURE.md §5.2). Home is the
 *  mark and the switcher's first; every line and project is in the switcher. */
function FactoryNav({ projects, here, onPage, area }: { projects: Project[]; here: string; onPage: (g: RailGroup[]) => void; area?: { to: string; view: 'overview' | 'tools' | 'reports' } }) {
  const groups = factoryGroups(here, projects.length);
  /* an area's page wears its own tabs — Overview · Tools · Reports (16 November, docs/NAV.md N2) */
  return <NavChrome groups={groups} kind="factory" home={projects} onPage={onPage} here={here} tabsOver={area ? areaTabs(area.to, area.view) : ['tools', 'allactions', 'luna'].includes(here) ? [] : undefined} />;
}

/* ------------------------------------------------------------------------- */
/*  THE CHROME — the rail on a laptop, the bar and its sheet on a phone      */
/* ------------------------------------------------------------------------- */

function NavChrome({ groups, project, bar, home, kind = 'factory', line, onPage, here, tabsOver }: {
  /** A page's own tabs in place of its scope's — an area's (docs/NAV.md N2). */
  tabsOver?: RailLine[];
  /** The page on, when the scope's own pages do not name it (Today, W7). */
  here?: string;
  groups: RailGroup[]; project?: Project; model?: PlanModel; bar?: RailLine[];
  /** Off a project: the control room's jobs, for its Reports. */
  home?: Project[];
  kind?: 'factory' | 'line' | 'project';
  /** On a line: which, for its Reports. */
  line?: { id: string; name: string };
  /** Told the groups, so the context bar can name the page that is on. */
  onPage?: (g: RailGroup[]) => void;
}) {
  /* ＋ on the bar only for somebody who may take a problem here (B0: never a client inside a project) */
  const may = useCanTakeProblem(project?.id);
  /* the page header's slot for the tabs (ui/tabsSlot — minimal v2: under the title) */
  const tabsSlot = useTabsSlot();
  /* ONE MENU, NEVER CHANGING (23 October) — the scope's own pages are tabs across the top */
  const all = groups.flatMap(g => g.lines);
  const onKey = here && ['today', 'tools', 'allactions', 'luna', 'overview', 'freports'].includes(here) ? here : all.find(l => l.on && l.key !== 'up')?.key ?? '';
  /* the place you are in, named in the menu under Factory or Projects (27 October: "Where am I?") */
  const place = kind === 'line' && line ? { name: line.name, to: lineHref(line.id) } : kind === 'project' && project ? { name: project.name, to: `/project/${project.id}` } : undefined;
  const menu = menuGroups(onKey, kind, kind === 'factory' ? all.find(l => l.key === 'projects')?.n ?? 0 : 0, place);
  const five = bar ?? menuBar(menu, may);
  const tabs = bar ? [] : tabsOver ?? (kind === 'factory' ? (FACTORY_PAGES.has(onKey) ? factoryTabs(onKey) : []) : scopeTabs(groups));
  const [more, setMore] = useState(false);
  const [reports, setReports] = useState(false);
  /* a stage-gate project's More tab — the pages that are not tabs of their own (ui/rail commissioningGroups) */
  const [scopeMore, setScopeMore] = useState(false);
  const moreLines = all.filter(l => l.inMore).map(l => ({ ...l, sub: false }));
  /* Both close when the page under them changes — a sheet left open over a
     new screen is the old screen's. */
  const hash = useHash();
  useEffect(() => { setMore(false); setReports(false); setScopeMore(false); }, [hash]);
  /* told again when the page changes or the lines it is on arrive (a project's lines are read after it) */
  const onSaid = all.filter(l => l.on || (l.sub && l.to?.startsWith('/lines/'))).map(l => `${l.key}:${l.label}:${l.on}`).join(',');
  useEffect(() => { onPage?.(groups); }, [onSaid]); // eslint-disable-line react-hooks/exhaustive-deps

  const go = (l: RailLine) => {
    setMore(false); setScopeMore(false);
    if ((l.key === 'reports' || l.key === 'preports') && !l.to) { setReports(true); return; }   /* a place's own Reports tab is a page (docs/NAV.md) */
    if (l.key === 'pmore') { setScopeMore(true); return; }
    if (l.key === 'more') { setMore(true); return; }
    if (l.key === 'plus') { openQuickSnag(); return; }
    if (l.to) nav(l.to);
  };

  return (
    <>
      <aside className="nv-rail" aria-label="Menu">
        {/* LOOK E (docs/LOOK.md): the mark, the name and the tagline at the head of the navy frame */}
        <div className="nv-rail-head">
          <button type="button" className="nv-rail-brand" onClick={() => nav('/')} aria-label={`${PRODUCT.name} — home`}>
            <LogoMark size={34} id="rail" />
          </button>
          <p className="nv-rail-tag">{PRODUCT.line}</p>
        </div>
        <RailList groups={bar ? [] : menu} go={go} />
        <SyncChip onOpen={openAccount} />
      </aside>
      {/* the scope's tabs under the page's title when the page has a header (ui/tabsSlot — minimal v2), else where they always were */}
      {tabs.length > 0 && (() => {
        return <ScopeTabs label={`${kind === 'line' ? line?.name ?? 'This line' : kind === 'project' ? project?.name ?? 'This project' : 'The factory'} — its pages`} tabs={tabs} go={go} slot={tabsSlot} />;
      })()}
      <nav className="nv-bar" aria-label="Menu">
        {five.map(l => (
          <button key={l.key} type="button" className={'nv-bi' + (l.on ? ' is-on' : '') + (l.key === 'plus' ? ' is-plus' : '')} onClick={() => go(l)}
            aria-current={l.on ? 'page' : undefined}
            aria-label={l.key === 'plus' ? 'Add a problem here' : l.late || l.failed || l.problem ? [l.label, l.late ? `${l.late} late` : '', l.failed ? `${l.failed} failed` : '', l.problem ? `${l.problem} a problem` : ''].filter(Boolean).join(', ') : undefined}>
            <span className={'nv-bi-ic' + (l.late || l.failed ? ' is-late' : l.problem ? ' is-problem' : '')}><Icon name={l.icon ?? 'board'} size={22} /></span>
            <span className="nv-bi-l">{l.label}</span>
          </button>
        ))}
      </nav>
      {scopeMore && (
        <Sheet open onClose={() => setScopeMore(false)} title="More">
          <div className="nv-sheet nv-scope-more"><RailList groups={[{ lines: moreLines }]} go={go} /></div>
        </Sheet>
      )}
      {more && (
        <Sheet open onClose={() => setMore(false)} title="Menu">
          <div className="nv-sheet">
            <SheetRow label="Search lines, machines and records" onClick={() => { setMore(false); openSearch(); }} />
            <RailList groups={menu} go={go} />
          </div>
        </Sheet>
      )}
      {reports && project && <ReportsSheet project={project} onClose={() => setReports(false)} />}
      {reports && !project && line && <LineReports line={line} onClose={() => setReports(false)} />}
      {reports && !project && !line && home && <ControlRoomReports projects={home} onClose={() => setReports(false)} />}
    </>
  );
}

/** The lines, as they are drawn in the rail and in the phone's sheet alike:
 *  a square that says the state, the name, the count on the right with its
 *  late part red. The line you are on is a soft surface, never the brand. */
function RailList({ groups, go }: { groups: RailGroup[]; go: (l: RailLine) => void }) {
  return (
    <>
      {groups.map((g, i) => (
        <div key={g.label ?? i} className={'nv-grp' + (g.foot ? ' is-foot' : '')}>
          {g.label && <p className="nv-grp-l">{g.label}</p>}
          {g.lines.map(l => (
            <button key={l.key} type="button" className={'nv-ri' + (l.on ? ' is-on' : '') + (l.sub ? ' is-sub' : '') + (l.key === 'place' ? ' is-place' : '') + (l.problem || (l.late && l.failed) ? ' is-wrap' : '')}
              onClick={() => go(l)} aria-current={l.on ? 'page' : undefined}>
              {l.icon && l.bare
                ? <Icon name={l.icon} size={18} />
                : <span className={'nv-sq is-' + l.state + (l.bare ? ' is-bare' : '')} aria-hidden />}
              <span className="nv-ri-l">{l.label}</span>
              {!!l.n && (
                <span className="nv-n">{l.n}{!!l.late && <> · <i>{l.late} late</i></>}{!!l.failed && <> · <i>{l.failed} failed</i></>}{!!l.problem && <> · <i className="is-a">{l.problem} a problem</i></>}</span>
              )}
            </button>
          ))}
        </div>
      ))}
    </>
  );
}
