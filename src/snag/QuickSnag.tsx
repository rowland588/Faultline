import { getStudy, putPaceTodo, type PaceTodoRow } from '../db';
import { studyHref } from '../lib/studyLinks';
import { withActionSources, type ActionSource } from '../lib/actionSources';
/* THE SNAG BUTTON, AND THE SHEET IT OPENS — on every screen of the frame.
 *
 * Rowland, 6 October: "made for on the move: spot an issue … visible at all
 * times regardless." So the Snag button is in the top bar on a laptop and a
 * round button above the foot bar on a phone, and it opens one short sheet:
 * the pictures first (the camera is one tap — nothing grabs the keyboard),
 * then what is wrong, which line, which machine, which project. "Save and snag
 * another" keeps the line, machine and project and clears the rest, because
 * several snags on one line in a row is the point.
 *
 * The same sheet edits one from the Snags page (snag/QuickSnagsScreen):
 * status, whose, by when, the latest word — everything, always, closed or
 * sent. WHICH RECORD: a Snag (snag/quick). WHERE IT SHOWS: the Snags page,
 * the line's own Evidence list, and — once sent — the job's Fixes page and
 * customer report as a problem.
 *
 * A PROBLEM FOR A PROJECT IS ASSIGNED, NEVER MOVED. On 8 October Save moved
 * it into the job (a fix, or an action on the board) and closed it here as
 * "Moved to <job>". Rowland, 12 October, after "Moved to Line 2A — a fix on
 * its Fixes page": "No idea what that is." So naming a project only says
 * which it is for: the problem stays on the Problems page with its journey,
 * "for" that project, and shows on the job's own view, where it is made a
 * fix in one tap when one is wanted. */
import { useEffect, useState } from 'react';
import { Sheet } from '../ui/Sheet';
import { Evidence } from '../ui/EvidenceDoors';
import { EvidenceViewer, withPins } from '../ui/Evidence';
import { Icon } from '../ui/Icon';
import { offerUndo } from '../ui/Undo';
import { addSnag, patchSnag, listWorkspaces, allPaceLines, actionProjectLine, listAllPrograms, listAllAssets } from '../db';
import { useMachinesOf } from '../lib/useLineRecords';
import { programsOnLine } from '../lib/lineRecords';
import { nav } from '../state/useRoute';
import { useProjects } from '../lib/useProjects';
import { useAccess } from '../cloud/access';
import { uid } from '../lib/ids';
import type { MediaRef, Workspace } from '../types';
import { SNAG_STATUS_META, dueFromInput, dueToInput, type Snag, type SnagStatus } from './types';
import { pinSnag, recall, remember } from './quick';
import { addLineToFactory, isAreaPlace, liveProductionLines, machineOntoLine } from '../lib/lines';
import { factoryLinesOf, type JobLine } from '../lib/lineRecords';
import { withToolLink, type ToolLink } from './toolLink';
import { ensureHoldingLine, holdingName, holdingOf, isHolding, placesFor, storedVisit, visitForCustomer, visitsOf, type Visit } from '../lib/visits';
import { customerKey } from '../lib/customers';
import type { ProjectActionLine } from '../lib/projectActionLine';

/* ---- one way in, from anywhere: the button, the FAB, a row on the page ---- */
/** RAISED FROM INSIDE A TOOL (docs/TOOL-PROBLEMS.md — Rowland, 11 November: "raise a problem from inside the tool … a specific station or a
 *  specific place, specific asset, where it's then held within the tool"): the same sheet, its line, project and machine already said, the
 *  pictures already on that part offered to go with it (the same files — a reference, never a copy), and the tool record it is held by. */
export interface RaiseFrom {
  intent?: 'action';
  sources?: ActionSource[];
  action?: string;
  onSaved?: (s: Snag) => void;
  onActionSaved?: (a: PaceTodoRow) => void;
  /** The tool record it is held by — absent when it is raised from a finding instead. */
  tool?: ToolLink;
  tools?: ToolLink[];
  /** RAISED FROM WHAT Faultline FOUND (docs/LUNAR-KNOWLEDGE.md §1): the finding's entry id, carried on the problem so its fix's outcome
   *  finds its way back to the finding; the reason the finding names, and its words to start from — the person's to change. */
  finding?: string;
  reason?: string;
  words?: string;
  /** "Stops across workstations — Cellox trial › Sealer", said at the top of the sheet. */
  said: string;
  /** RAISED IN AN AREA ITSELF, on no line of it (docs/AREAS.md A4): the area's name — the problem goes on the area's own place
   *  (lib/areaPlace), given as `workspaceId`. */
  area?: string;
  workspaceId?: string;
  projectLine?: ProjectActionLine;
  projectId?: string;
  machine?: string;
  media?: MediaRef[];
}
type Opener = (s?: Snag, from?: RaiseFrom) => void;
let opener: Opener | null = null;
export const openQuickSnag: Opener = (s, from) => opener?.(s, from);

/** MAY THIS PERSON TAKE A PROBLEM HERE? Inside a project only if they may
 *  change its work (lib/access can.edit): a client's rows are never sent
 *  (cloud/sync), so a problem a client saved stayed on their device alone,
 *  silently (docs/STRUCTURE.md §17, found 22 October). Off a project the
 *  database decides, as before. */
export function useCanTakeProblem(projectId?: string): boolean {
  const can = useAccess(projectId ?? '');
  return !projectId || can.edit;
}

export function QuickSnagButton({ projectId }: { projectId?: string }) {
  if (!useCanTakeProblem(projectId)) return null;
  return (
    <button type="button" className="btn btn-primary qs-top" onClick={() => openQuickSnag()}>
      <Icon name="camera" size="1.05em" />Problem
    </button>
  );
}

/** Mounted once, in the frame. Starts on the line and job you are in. */
export function QuickSnagHost({ wsId, projectId }: { wsId?: string; projectId?: string }) {
  const [open, setOpen] = useState<{ snag?: Snag; from?: RaiseFrom; n: number } | null>(null);
  useEffect(() => {
    opener = (s, from) => setOpen(o => ({ snag: s, from, n: (o?.n ?? 0) + 1 }));
    return () => { opener = null; };
  }, []);
  return (
    <>
      {/* the round button over the page went on 23 October: on a phone ＋ sits in the bar (ui/rail
          menuBar), at a desk Problem is in the context bar (docs/STRUCTURE.md §5.3, D6) */}
      {open && <QuickSnagSheet key={open.n} snag={open.snag} from={open.from} wsId={from(open.from, wsId)} projectId={open.from ? open.from.projectId : projectId} onClose={() => setOpen(null)} />}
    </>
  );
}

/** The line a problem raised from a tool starts on: the tool record's, else the page's. */
const from = (f: RaiseFrom | undefined, wsId?: string): string | undefined => f?.workspaceId ?? wsId;

const NEW_LINE = '__new__';
/** THE HOLDING PLACE (lib/visits, C3): a visit at a customer with no line yet — the problem is held at the customer, placed on a line later. */
const HOLD = '__hold__';
/** The line not said yet — a job on several lines asks which (FLOW-AUDIT #5). */
const ASK = '';

function QuickSnagSheet({ snag, from: raised, wsId, projectId, onClose }: {
  snag?: Snag; from?: RaiseFrom; wsId?: string; projectId?: string; onClose: () => void;
}) {
  const { projects } = useProjects();
  const [lines, setLines] = useState<Workspace[] | null>(null);
  const [media, setMedia] = useState<MediaRef[]>(snag?.media ?? raised?.media ?? []);
  const actionMode = raised?.intent === 'action';
  const [action, setAction] = useState(snag?.proposedSolution ?? raised?.action ?? '');
  const [unplacedClient, setUnplacedClient] = useState('');
  const [clients, setClients] = useState<string[]>([]);
  const [words, setWords] = useState(snag?.problem ?? raised?.words ?? '');
  /* WHICH LINE — decided once the lines are read: its own; the line this page is on; THE JOB'S OWN LINE when a
     job is open, never the last line used (FLOW-AUDIT #5: "a problem taken inside Line 2 commissioning is filed on
     Line 7 ... the last line used, not the job's own line"), and asked when the job is on several; else the last used. */
  const [line, setLine] = useState<string>(snag?.workspaceId ?? raised?.projectLine?.workspaceId ?? ASK);
  const [linePicked, setLinePicked] = useState(!!snag);
  const [jobLines, setJobLines] = useState<JobLine[]>([]);
  const [newLine, setNewLine] = useState('');
  const [machine, setMachine] = useState(snag?.targetAsset ?? raised?.machine ?? '');
  /* ITS PRIORITY — Critical · High · Low (lib/snagsReport); on a job it is the problem's flag there. */
  const [priority, setPriority] = useState<'critical' | 'high' | 'low'>(snag?.priority ?? 'low');
  const [project, setProject] = useState(snag ? (snag.projectId ?? '') : raised ? (raised.projectId ?? '') : (projectId ?? recall('project')));
  const [status, setStatus] = useState<SnagStatus>(snag?.status ?? 'open');
  const [owner, setOwner] = useState(snag?.owner ?? '');
  const [due, setDue] = useState(dueToInput(snag?.dueAt));
  const [update, setUpdate] = useState(snag?.latestUpdate ?? '');
  const [viewing, setViewing] = useState<MediaRef | null>(null);
  const [busy, setBusy] = useState(false);
  const [saveError, setSaveError] = useState('');
  const [saved, setSaved] = useState(0);
  const [linePrograms, setLinePrograms] = useState<{ id: string; what: string }[]>([]);
  /* THE VISIT IN HAND (lib/visits, C3) — its customer's holding place offered, and chosen at a customer with no line yet */
  const [visit, setVisit] = useState<Visit | undefined>();

  const ownLine = snag?.workspaceId;
  useEffect(() => {
    let live = true;
    void Promise.all([listWorkspaces(), allPaceLines(), import('../db').then(d => d.listAllStudies()), import('../lib/activeClient').then(m => m.activeClientNow())]).then(async ([all, pl, studies, ac]) => {
      /* the lines worked on now — an archived project's go with it (13 October audit); the problem's own line always kept;
         ONE CLIENT AT A TIME (lib/activeClient, C1/C3): with a client chosen out of several, only that client's lines are offered */
      const keep = new Set((await liveProductionLines(all)).map(w => w.id));
      const theClient = (w: Workspace) => !(ac.several && ac.client) || customerKey(w.clientName) === customerKey(ac.client);
      /* an area's own place is offered only when the problem is raised in it (lib/areaPlace) — it is never a line to pick */
      const ws = all.filter(w => (keep.has(w.id) && theClient(w)) || w.id === ownLine || (w.id === wsId && isAreaPlace(w)));
      const v = snag ? undefined : visitForCustomer(visitsOf(studies), storedVisit(), ac.client);
      if (!live) return;
      setLines(ws); setJobLines(pl); setVisit(v); setClients(ac.clients); setUnplacedClient(ac.client || (ac.clients.length === 1 ? ac.clients[0] : '') );
      if (raised?.projectLine) { setLine(raised.projectLine.workspaceId); return; }
      if (actionMode && !ownLine && !wsId && !projectId) { setLine(HOLD); return; }
      /* at a customer with no line of its floor yet, the problem is held at the customer — never a line invented for it */
      if (v && !ownLine && !wsId && !raised && !placesFor(ws, v.client).length) { const h = holdingOf(ws, v.client); setLine(h?.id ?? HOLD); return; }
      const onFloor = (id?: string) => (id && ws.some(w => w.id === id) ? id : undefined);
      /* A remembered line that has gone is no line: the first one, or a new one. */
      const fallback = onFloor(recall('line')) ?? ws[0]?.id ?? NEW_LINE;
      if (ownLine) { setLine(l => onFloor(l) ?? fallback); return; }
      const theirs = factoryLinesOf(projectId ?? '', pl).filter(id => onFloor(id));
      setLine(onFloor(wsId) ?? (theirs.length === 1 ? theirs[0] : theirs.length > 1 ? ASK : undefined) ?? (actionMode ? HOLD : fallback));
    });
    return () => { live = false; };
  }, [ownLine, wsId, projectId]); // eslint-disable-line react-hooks/exhaustive-deps -- snag and raised are fixed for the sheet (mounted afresh, keyed)
  /* the lines of the job it is for, on the floor — offered first, and asked for when there are several */
  const linesOfJob = (pid: string) => factoryLinesOf(pid, jobLines).filter(id => lines?.some(w => w.id === id));
  const theirs = project ? linesOfJob(project) : [];
  /* another job picked, the line not picked yet: that job's line, or asked */
  const pickProject = (pid: string) => {
    setProject(pid);
    if (snag || linePicked) return;
    const t = pid ? linesOfJob(pid) : [];
    const last = recall('line');
    if (t.length === 1) setLine(t[0]);
    else if (t.length > 1) setLine(ASK);
    else if (actionMode) setLine(HOLD);
    else if (line === ASK) setLine(last && lines?.some(w => w.id === last) ? last : lines?.[0]?.id ?? NEW_LINE);
  };
  const pickLine = (id: string) => { setLine(id); setLinePicked(true); setMachine(''); };
  useEffect(() => { if (project && projects.length && !projects.some(p => p.id === project)) setProject(''); }, [projects, project]);
  /* THE MACHINES TO PICK FROM — the line's, in flow order, with the machines
     its jobs brought onto it, and the job's own when it is for one (lib/
     lineRecords machinesOf). Rowland, 12 October: "it doesn't show our
     current machines to pick from — they should"; flow audit #14: never
     another line's. */
  const lineMachines = useMachinesOf(line === NEW_LINE || line === HOLD ? undefined : line, project || undefined);

  useEffect(() => {
    if (!line || line === ASK || line === NEW_LINE || line === HOLD) { setLinePrograms([]); return; }
    let live = true;
    void Promise.all([listAllPrograms(), allPaceLines(), listAllAssets()]).then(([progs, jl, assets]) => {
      if (!live) return;
      const mach = machine.trim().toLowerCase();
      const onLine = programsOnLine(line, progs.filter(p => !p.deletedAt), jl);
      const narrowed = mach
        ? onLine.filter(p => {
          if (!p.assetId) return true;
          const name = assets.find(a => a.id === p.assetId)?.name?.trim().toLowerCase();
          return !name || name === mach;
        })
        : onLine;
      setLinePrograms(narrowed.slice(0, 16).map(p => ({ id: p.id, what: p.what.trim() || 'Program' })));
    });
    return () => { live = false; };
  }, [line, machine]);

  const tieProgram = (what: string) => {
    const tag = what.trim();
    if (!tag) return;
    setWords(w => (w.includes(tag) ? w : (w.trim() ? `${w.trim()} · ${tag}` : tag)));
  };

  const ws = lines?.find(w => w.id === line);
  /* a project this person may only read takes no problem from them: said, and Save held */
  const mayForProject = useCanTakeProblem(project || undefined);
  const ready = mayForProject && (actionMode ? !!action.trim() && (line !== HOLD || !!project || clients.length < 2 || !!unplacedClient) : (words.trim() || media.length > 0)) && line !== ASK && (line !== NEW_LINE || newLine.trim()) && !busy;
  const holding = visit && (line === HOLD || isHolding(ws));

  const save = async (another: boolean) => {
    if (!ready) return;
    setBusy(true); setSaveError('');
    try {
      if (actionMode) {
        const workspaceId = line === HOLD ? undefined : line === NEW_LINE ? (await addLineToFactory(newLine.trim())).id : line;
        const lineId = raised?.projectLine?.id ?? actionProjectLine(project, workspaceId, jobLines);
        const inherited = await Promise.all((raised?.tools ?? []).map(l => getStudy(l.studyId)));
        const toolSources: ActionSource[] = inherited.flatMap(s => s && !s.deletedAt ? [{kind:'study' as const,id:s.id,href:studyHref(s),label:s.name || s.tool,how:s.tool === 'talk' ? 'ai' as const : 'record' as const}] : []);
        const t = Date.now();
        const row: PaceTodoRow = {id:uid(), ...(project ? {projectId:project} : {standalone:true}), ...(lineId ? {lineId} : {}), ...(workspaceId ? {workspaceId} : {}),
          ...(ws?.clientName || (!project && unplacedClient) ? {clientName:ws?.clientName || unplacedClient} : {}),
          what:action.trim(), why:words.trim(), where:machine.trim(), who:owner.trim(), when:'', ...(due ? {due} : {}),
          state:'todo', media, sources:withActionSources(raised?.sources,toolSources), createdAt:t, updatedAt:t};
        await putPaceTodo(row, !!raised?.projectLine);
        raised?.onActionSaved?.(row); onClose(); return;
      }
      let workspaceId = line;
      if (line === NEW_LINE) {
        const w = await addLineToFactory(newLine.trim());   /* a new line goes into Your factory, at the end of the floor */
        workspaceId = w.id;
        setLines(ls => [w, ...(ls ?? [])]); setLine(w.id); setNewLine('');
      }
      if (line === HOLD && visit) {
        const w = await ensureHoldingLine(visit.client, visit.site);   /* the customer's holding place, made on the first capture */
        workspaceId = w.id;
        setLines(ls => [w, ...(ls ?? [])]); setLine(w.id);
      }
      const t = Date.now();
      const fields = {
        workspaceId, problem: words.trim() || (actionMode ? action.trim() : ''), ...(actionMode ? { proposedSolution: action.trim(), sources: withActionSources(snag?.sources, raised?.sources ?? []) } : {}), media, targetAsset: machine.trim() || undefined, projectId: project || undefined, priority,
      };
      /* raised from a tool: held by that record (snag/toolLink), and whose and by when asked at once */
      const fromTool = raised && !snag ? { ...((raised.tool || raised.tools?.length) ? { tools: raised.tool ? withToolLink((raised.tools ?? []).map(({raised:_raised,...l})=>l), {...raised.tool, raised:true}) : (raised.tools ?? []).map(({raised:_raised,...l})=>l) } : {}), ...(raised.finding ? { fromFinding: raised.finding } : {}), ...(raised.reason ? { targetCategory: raised.reason } : {}), owner: owner.trim() || undefined, dueAt: dueFromInput(due) } : {};
      let kept: Snag;
      if (snag) {
        /* what this sheet shows, patched into the row as it is stored now — a journey step or a mark
           added elsewhere while it was open is kept (FLOW-AUDIT #4) */
        kept = await patchSnag(snag.id, cur => ({
          ...fields, status, owner: owner.trim() || undefined, dueAt: dueFromInput(due),
          latestUpdate: update.trim() || undefined,
          latestUpdateAt: update.trim() !== (cur.latestUpdate ?? '') ? t : cur.latestUpdateAt,
          closedAt: status === 'closed' ? (cur.closedAt ?? t) : undefined,
        })) ?? { ...snag, ...fields };
      } else {
        kept = { id: uid(), ...fields, ...fromTool, status: 'open', raisedAt: t, updatedAt: t };
        await addSnag(kept);
      }
      /* a machine typed here joins its line's list — every machine is on a line (lib/lines) */
      if (workspaceId && workspaceId !== NEW_LINE && workspaceId !== HOLD) await machineOntoLine(workspaceId, machine);
      remember('line', workspaceId); remember('project', project);
      raised?.onSaved?.(kept);
      if (another && !raised) { setWords(''); setMedia([]); setSaved(n => n + 1); } else onClose();
    } catch (error) {
      setSaveError(error instanceof Error ? error.message : 'Could not save. Please try again.');
    } finally { setBusy(false); }
  };

  const remove = async () => {
    if (!snag) return;
    await patchSnag(snag.id, { deletedAt: Date.now() });
    offerUndo('Problem deleted', async () => { await patchSnag(snag.id, { deletedAt: undefined }); });
    onClose();
  };

  return (
    <Sheet open onClose={onClose} title={actionMode ? 'Create action' : snag ? 'The problem' : raised ? 'Raise a problem here' : 'Problem — spot an issue'}>
      <div className="qs" data-quick-capture {...(raised?.tool ? { 'data-raise-from': raised.tool.studyId } : {})} {...(raised?.finding ? { 'data-raise-finding': raised.finding } : {})}>
        {saveError && <p role="alert">{saveError}</p>}
        {raised && !snag && (
          <p className="sub qs-from" data-qs-from>
            {actionMode ? 'Action from' : 'Raised from'} <b>{raised.said}</b> — {actionMode ? 'the source stays linked. Creating an action does not verify the finding.' : raised.tool ? 'it is held there and on Problems.' : raised.area ? 'held in the area itself, on no line of it, and on Problems.' : 'linked to it, so whether its fix works comes back to it.'}
            {(raised.media?.length ?? 0) > 0 && <> {raised.media?.length === 1 ? 'The picture on it goes with it' : `The ${raised.media?.length} pictures and clips on it go with it`} — tap one to take it off.</>}
          </p>
        )}
        <Evidence media={media} kind="found" onView={setViewing}
          onAdd={async refs => { setMedia(m => [...m, ...refs]); }} />
        {actionMode && <label className="cw-f cw-f-wide"><span>WHAT WILL WE DO</span><textarea rows={2} value={action} maxLength={1000} aria-label="Action" autoFocus placeholder="The next step to take" onChange={e => setAction(e.target.value)} /></label>}
        <label className="cw-f cw-f-wide"><span>{actionMode ? 'WHY / FINDING' : 'WHAT’S WRONG'}</span>
          <textarea rows={2} value={words} maxLength={600} placeholder="e.g. Guard on the infeed conveyor is loose"
            onChange={e => setWords(e.target.value)} /></label>
        <p className="sub qs-anchor-lede">{actionMode ? 'Keep it at the right place. A project or line is optional.' : 'Anchor the fault on the line — area, machine and program when it matters.'}</p>
        <div className="qs-row">
          <label className="cw-f"><span>AREA (LINE)</span>
            <select value={line} disabled={!!raised?.projectLine} onChange={e => pickLine(e.target.value)} aria-label="Which line">
              {raised?.projectLine && !lines?.some(w => w.id === raised.projectLine?.workspaceId) && <option value={raised.projectLine.workspaceId}>{raised.projectLine.name}</option>}
              {line === ASK && <option value={ASK} disabled>Which line?</option>}
              {actionMode && <option value={HOLD}>Not on a line yet</option>}
              {(lines ?? []).map(w => <option key={w.id} value={w.id}>{w.name}</option>)}
              {!actionMode && visit && !holdingOf(lines ?? [], visit.client) && <option value={HOLD}>{holdingName(visit.client)}</option>}
              <option value={NEW_LINE}>A new line…</option>
            </select></label>
        </div>
        {actionMode && !project && line === HOLD && clients.length > 1 && <label className="cw-f"><span>CLIENT</span><select aria-label="Action client" value={unplacedClient} onChange={e => setUnplacedClient(e.target.value)}><option value="">Choose a client</option>{clients.map(c => <option key={c} value={c}>{c}</option>)}</select></label>}
        {!actionMode && holding && visit && <p className="sub qs-hold" data-qs-hold>Held at {visit.client} — not on a line yet. Once you know its line, place it there from the visit’s page or here.</p>}
        {/* A JOB ON SEVERAL LINES ASKS WHICH — as it asks for the machine — its lines first */}
        {line === ASK && theirs.length > 1 && (
          <div className="qs-mach qs-ask" role="group" aria-label="Which of the project's lines">
            <span className="qs-l">{projects.find(p => p.id === project)?.name ?? 'The project'} is on {theirs.length} lines — which is it on?</span>
            <div className="chip-row">
              {theirs.map(id => <button key={id} type="button" className="chip" onClick={() => pickLine(id)}>{lines?.find(w => w.id === id)?.name}</button>)}
            </div>
          </div>
        )}
        {line === NEW_LINE && (
          <label className="cw-f cw-f-wide"><span>NAME THE LINE</span>
            <input value={newLine} maxLength={80} placeholder="e.g. Line 4" onChange={e => setNewLine(e.target.value)} /></label>
        )}
        {(() => {
          const seen = new Set<string>();
          const choices = lineMachines.filter(a => { const k = a.trim().toLowerCase(); if (!k || seen.has(k)) return false; seen.add(k); return true; });
          const typed = !!machine && !choices.some(a => a.toLowerCase() === machine.trim().toLowerCase());
          return (
            <div className="qs-mach" role="group" aria-label="Which machine">
              <span className="qs-l">MACHINE <i className="cw-f-opt">if it is one</i></span>
              {choices.length > 0 && (
                <div className="chip-row">
                  {choices.map(a => (
                    <button key={a} type="button" className={'chip' + (machine.trim().toLowerCase() === a.toLowerCase() ? ' on' : '')} aria-pressed={machine.trim().toLowerCase() === a.toLowerCase()}
                      onClick={() => setMachine(m => (m.trim().toLowerCase() === a.toLowerCase() ? '' : a))}>{a}</button>
                  ))}
                </div>
              )}
              <input className="text-input qs-mach-other" value={typed ? machine : ''} maxLength={80} placeholder={choices.length ? 'Another machine…' : 'Which machine? e.g. Bagger'}
                aria-label="Another machine" onChange={e => setMachine(e.target.value)} />
            </div>
          );
        })()}
        {linePrograms.length > 0 && (
          <div className="qs-mach" role="group" aria-label="Which program">
            <span className="qs-l">PROGRAM <i className="cw-f-opt">if the fault is on a product run</i></span>
            <div className="chip-row">
              {linePrograms.map(p => (
                <button key={p.id} type="button" className="chip" onClick={() => tieProgram(p.what)}>{p.what}</button>
              ))}
            </div>
            {ws && (
              <button type="button" className="linkish btn-sm" onClick={() => nav(`/programs?line=${encodeURIComponent(ws.id)}`)}>
                Every program on {ws.name} ›
              </button>
            )}
          </div>
        )}
        <label className="cw-f cw-f-wide"><span>PROJECT <i className="cw-f-opt">if it is for one</i></span>
          <select value={project} disabled={!!raised?.projectLine} onChange={e => pickProject(e.target.value)} aria-label="Which project">
            {raised?.projectLine && !projects.some(p => p.id === project) && <option value={raised.projectLine.projectId}>Reading project…</option>}
            <option value="">No project</option>
            {projects.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select></label>
        {!actionMode && <>
        <div className="qs-mach" role="group" aria-label="Priority">
          <span className="qs-l">PRIORITY</span>
          <div className="chip-row">
            {(['critical', 'high', 'low'] as const).map(k => (
              <button key={k} type="button" className={'chip qs-prio is-' + k + (priority === k ? ' on' : '')} aria-pressed={priority === k} onClick={() => setPriority(k)}>
                {k === 'critical' ? 'Critical' : k === 'high' ? 'High' : 'Low'}</button>
            ))}
          </div>
        </div>
        </>}
        {raised && !snag && (
          <div className="qs-row">
            <label className="cw-f"><span>WHOSE</span>
              <input value={owner} maxLength={60} placeholder="Name" aria-label="Whose is it" onChange={e => setOwner(e.target.value)} /></label>
            <label className="cw-f"><span>BY WHEN</span>
              <input type="date" value={due} aria-label="By when" onChange={e => setDue(e.target.value)} /></label>
          </div>
        )}
        {snag && <>
          <div className="qs-mach" role="group" aria-label="Status">
            <span className="qs-l">STATUS</span>
            <div className="chip-row">
              {(Object.keys(SNAG_STATUS_META) as SnagStatus[]).map(k => (
                <button key={k} type="button" className={'chip qs-st' + (status === k ? ' on' : '')} aria-pressed={status === k}
                  style={status === k ? { background: SNAG_STATUS_META[k].color, borderColor: SNAG_STATUS_META[k].color } : undefined}
                  onClick={() => setStatus(k)}>{SNAG_STATUS_META[k].label}</button>
              ))}
            </div>
          </div>
          <div className="qs-row">
            <label className="cw-f"><span>WHOSE</span>
              <input value={owner} maxLength={60} placeholder="Name" onChange={e => setOwner(e.target.value)} /></label>
            <label className="cw-f"><span>BY WHEN</span>
              <input type="date" value={due} onChange={e => setDue(e.target.value)} /></label>
          </div>
          <label className="cw-f cw-f-wide"><span>LATEST</span>
            <input value={update} maxLength={200} placeholder="What is happening with it" onChange={e => setUpdate(e.target.value)} /></label>
        </>}
        {!mayForProject && <p className="sub qs-ro" role="status">You can read {projects.find(p => p.id === project)?.name ?? 'this project'}; its problems are taken by its team.</p>}
        {saved > 0 && <p className="sub" role="status">Saved {saved} on {ws?.name ?? 'this line'} — take the next.</p>}
        <div className="ax-foot qs-foot">
          {snag
            ? <button type="button" className="btn qs-del" onClick={() => void remove()}>Delete</button>
            : <button type="button" className="btn" onClick={onClose}>{saved ? 'Done' : 'Cancel'}</button>}
          <span style={{ flex: 1 }} />
          {!snag && !raised && <button type="button" className="btn" disabled={!ready} onClick={() => void save(true)}>Save and take another</button>}
          <button type="button" className="btn btn-primary" disabled={!ready} onClick={() => void save(false)}>Save</button>
        </div>
      </div>
      {/* Tap the picture where it is wrong, and say what (ui/Evidence): the
          marks are kept on the photo — at once on a snag already kept. */}
      {viewing && <EvidenceViewer media={viewing} onClose={() => setViewing(null)}
        onPins={pins => { setMedia(m => withPins(m, viewing.id, pins)); if (snag) void pinSnag(snag.id, viewing.id, pins); }}
        onRemove={() => { setMedia(m => m.filter(x => x.id !== viewing.id)); setViewing(null); }} />}
    </Sheet>
  );
}
