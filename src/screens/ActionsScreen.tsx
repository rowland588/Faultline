import { openActionRecord } from '../ui/ActionRecord';
import { openQuickSnag,useCanTakeProblem } from '../snag/QuickSnag';
import { useEffect } from 'react';
import { useRoute } from '../state/useRoute';
import { methodByKey, methodOfProject } from '../lib/methods';
import { phaseActionSource, projectActionsHref, type ProjectActionLine } from '../lib/projectActionLine';
import type { ActionSource } from '../lib/actionSources';
/* A PROJECT'S ACTIONS — the team's action tracker (docs/PROJECTS.md, P3).
 * Rowland, 21 October: "who's doing what and when, why ... can we see who
 * the owner is ... it will pull the risks critical high low etc".
 *
 * Every thing the project owes, from wherever it was raised — a stage, a
 * test, a fix, a part of the plan, the board's actions, a check that keeps
 * a gain, what it waits on, the open critical problems and high risks, and
 * the register's problems taken for it — read the way its Needs you reads
 * them (lib/useProjectActions), so late here is late everywhere. Seen by
 * person, by when or by where; filtered to the late, the critical and high,
 * or the ones nobody has. A row opens its own record, where it is changed
 * (one door per record). Paper: the list for the meeting, and each person's
 * own (lib/projectActionsPdf). */
import { openProblem } from '../snag/ProblemPanel';
import { useMemo, useState } from 'react';
import { useProject, useProjects } from '../lib/useProjects';
import { actionClient, useClientEveryAction, useProjectActions, type ProjectActionsRead } from '../lib/useProjectActions';
import type { ClientScope } from '../lib/activeClient';
import { actionTiles, actionsClosing, byDate, byPerson, byProject, byWhere, type ActionGroup, type ProjectAction } from '../lib/projectActions';
import { PriorityPill, WhenPill } from '../ui/ActionPills';
import { LeanClosing, LeanTiles } from '../ui/Lean';
import { PageHeader } from '../ui/parts';
import { Fold } from '../ui/Fold';
import { openRecord } from '../ui/RecordDrawer';
import { planHref } from '../lib/plan';
import { nav } from '../state/useRoute';

type View = 'person' | 'date' | 'where' | 'project' | 'board';
type Only = 'all' | 'late' | 'priority' | 'nobody';
const VIEW_WORD: Record<View, string> = { person: 'Who', date: 'When', where: 'Where', project: 'Project', board: 'Board' };
/** THE BOARD (docs/ENTERPRISE-UX.md X4, 7 November — Planner's board by due date): the When groups as columns, every column drawn even
 *  when empty so the board keeps its shape, a card an action. */
const BOARD_COLS: { key: string; label: string }[] = [{ key: 'late', label: 'Late' }, { key: 'week', label: 'Due in the next 7 days' }, { key: 'later', label: 'Later' }, { key: 'none', label: 'No date agreed' }];
const ONLY_WORD: Record<Only, string> = { all: 'Everything', late: 'Late', priority: 'Critical and high', nobody: 'Nobody yet' };
/* what opens in the record's drawer, as on Needs you (screens/ProjectDashboardScreen) */
const IN_DRAWER = new Set(['test', 'fix', 'install', 'setup', 'handover']);

/** What an action opens — the register's problem, the record's drawer, or its place on the plan. The Factory's four questions open one the same way. */
export function openAction(a: ProjectAction) {
  if(a.todoId){openActionRecord(a.todoId);return;}
  if (a.snagId) { openProblem(a.snagId); return; }
  const x = a.item;
  if (!x) return;
  const projectId = x.jobId;
  if (x.kind === 'action' && x.id) { openActionRecord(x.id); return; }
  if (x.id && (x.critical || IN_DRAWER.has(x.kind))) openRecord(projectId, x.id);
  else nav(planHref(projectId, x));
}

/** A PROJECT'S ACTIONS (P3). */
export function ActionsScreen({ projectId }: { projectId: string }) {
  const { project, loading } = useProject(projectId);
  const { query } = useRoute();
  const read = useProjectActions(project, query.get('line'));
  if (loading || (project && !read)) return <p className="sub wrap">Reading the project’s actions…</p>;
  if (!project || !read) return <p className="sub wrap">That project is not on this device.</p>;
  if (read.invalidLine) return <div className="wrap"><p role="alert">This line is unavailable in this project.</p>
    <a href={'#' + projectActionsHref(projectId)}>All project actions</a></div>;
  const method = methodByKey(methodOfProject(project)), phase = method?.sections.find(s => s.name === query.get('phase'))?.name;
  const source = method && phase ? phaseActionSource(projectId, method, phase, read.line?.workspaceId) : undefined;
  return <ActionsPage key={[projectId, read.line?.id, phase].join('|')} read={read} name={project.name} projectId={projectId} line={read.line} source={source} />;
}

/** EVERY PROJECT'S ACTIONS AND EVERY LINE'S OWN PROBLEMS — the control room's
 *  (docs/PROJECTS.md, P4): the same page, a row marked with its project, seen
 *  by project too. */
export function EveryActionScreen() {
  const { projects, loading } = useProjects();
  const asked=useRoute().query.get('open');
  useEffect(()=>{if(asked)openActionRecord(asked);},[asked]);
  /* THE ACTIVE CLIENT'S (lib/activeClient, docs/CONSULTANT-WORKSPACE.md C1) — its projects and its lines; under All customers each row says whose */
  const { read, cs } = useClientEveryAction(projects);
  if (loading || !read) return <p className="sub wrap">Reading every project’s actions…</p>;
  return <ActionsPage read={read} cs={cs} />;
}

function ActionsPage({ read, name, projectId, cs, line, source }: { read: ProjectActionsRead; name?: string; projectId?: string; cs?: ClientScope; line?: ProjectActionLine; source?: ActionSource }) {
  const every = !name;
  const [view, setView] = useState<View>('person');
  const [only, setOnly] = useState<Only>('all');
  const [printing, setPrinting] = useState('');
  const [completed,setCompleted]=useState(false);
  const [created,setCreated]=useState<string>();
  const canCreate=useCanTakeProblem(projectId);

  const shown = useMemo(() => (completed ? read.completed ?? [] : read.rows).filter(a =>
    only === 'late' ? a.late : only === 'priority' ? a.priority === 'critical' || a.priority === 'high' : only === 'nobody' ? !a.who : true), [read, only,completed]);
  const groups: ActionGroup[] = useMemo(() => (completed || view === 'person' ? byPerson(shown) : view === 'date' || view === 'board' ? byDate(shown, read.today) : view === 'project' ? byProject(shown) : byWhere(shown)), [view, shown, read,completed]);
  const closing = actionsClosing(read.rows);
  /* whose: the client named under All customers, on the rows and the paper's band */
  const whose = (a: ProjectAction) => (cs?.all ? actionClient(cs, a) : '');
  const band = cs?.filtering ? cs.client : cs?.all ? 'All customers' : '';
  const title = line ? `${name} · ${line.name}` : name ?? (band ? `Actions — ${band}` : 'Actions');

  const paper = async (person?: string) => {
    if (printing) return;
    setPrinting(person ?? 'all');
    try {
      const { saveActionsPdf } = await import('../lib/projectActionsPdf');
      await saveActionsPdf({ project: title, printed: new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' }), today: read.today, rows:completed ? read.completed ?? [] : read.rows, done:completed ? [] : read.done,completed, ...(person ? { person } : {}), ...(cs?.all ? { client: (a: ProjectAction) => actionClient(cs, a) } : {}) });
    } catch (e) {
      console.error('actions pdf failed', e);
      window.alert('Sorry — the PDF could not be made. Please try again.');
    } finally { setPrinting(''); }
  };

  return (
    <div className="wrap act">

      {/* THE PAGE HEADER (docs/STRUCTURE.md §5.4, B3): its paper in Report ▾, named for what it is — it was a
          button saying PDF */}
      <PageHeader
        {...(projectId ? { back: { label: 'Now', to: `/project/${projectId}` } } : {})}
        eyebrow={<span className="pl-eyebrow">{every ? `WORK TO FOLLOW THROUGH${band ? ` · ${band.toUpperCase()}` : ''}` : 'ACTIONS · WHO IS DOING WHAT'}</span>}
        title={line ? 'Actions · ' + line.name : 'Actions'}
        primary={canCreate ? {label:'Create action',run:()=>openQuickSnag(undefined,{intent:'action',said:title,projectId,workspaceId:line?.workspaceId,projectLine:line,sources:source ? [source] : undefined,onActionSaved:a=>setCreated(a.id)})} : undefined}
        says={line ? <span className="sub">{name} · <a href={'#' + projectActionsHref(line.projectId)}>All project actions</a></span>
          : <span className="sub">{every ? 'Tasks, agreed actions and problems needing a plan — what, where, who and by when. Open a row to update the original record.' : 'Everything the project owes, from wherever it was raised — what, why, where, who and by when. Tap one to change it where it is kept.'}</span>}
        papers={[{ label: 'The action list', for: 'every open action as seen here — for the meeting', disabled: !!printing, make: () => paper() },
          { label: 'The action list — Excel', for: 'the same rows as a workbook to sort, filter and add to', make: () => void import('../lib/listXlsx').then(m => m.saveXlsx([m.actionsSheet(completed ? read.completed ?? [] : read.rows, every)], title, 'actions', read.today)) }]}
      />
      {created && <p className="sub" role="status">Action saved. <button type="button" className="linkish" onClick={()=>openActionRecord(created)}>Open action</button></p>}
      <div className="chip-row" role="tablist" aria-label="Action lists">
        <button type="button" role="tab" className={'chip'+(!completed ? ' on' : '')} aria-selected={!completed} onClick={()=>{setCompleted(false);setOnly('all');}}>Open</button>
        <button type="button" role="tab" className={'chip'+(completed ? ' on' : '')} aria-selected={completed} onClick={()=>{setCompleted(true);setOnly('all');setView('person');}}>Completed</button>
      </div>
      {!completed && <div className="row-inline qsl-f">
        <label className="field"><span className="field-label">Group by</span><select className="text-input" aria-label="Group actions by" value={view} onChange={e=>setView(e.target.value as View)}>{(Object.keys(VIEW_WORD) as View[]).filter(v=>every || v !== 'project').map(v=><option key={v} value={v}>{VIEW_WORD[v]}</option>)}</select></label>
        <label className="field"><span className="field-label">Show</span><select className="text-input" aria-label="Show actions" value={only} onChange={e=>setOnly(e.target.value as Only)}>{(Object.keys(ONLY_WORD) as Only[]).map(o=><option key={o} value={o}>{ONLY_WORD[o]}</option>)}</select></label>
      </div>}
      {!shown.length && <p className="qsl-empty">{completed ? 'No completed actions.' : read.rows.length ? `None ${only === 'late' ? 'late' : only === 'nobody' ? 'without a name' : 'critical or high'}.` : line ? 'No open actions on this line.' : every ? 'Nothing owed on any project or line.' : 'Nothing owed on the project.'}</p>}
      {!completed && view === 'board' && shown.length > 0 && (
        <div className="act-board" role="list" aria-label="Actions by when they are due">
          {BOARD_COLS.map(c => {
            const g = groups.find(x => x.key === c.key);
            return (
              <section key={c.key} className={`act-col is-${c.key}`} role="listitem" aria-label={c.label} data-board-col={c.key}>
                <h3 className="act-col-h">{c.label} <span className="act-col-n">{g?.rows.length ?? 0}</span></h3>
                {(g?.rows ?? []).map(a => (
                  <button key={a.key} type="button" className={'act-card' + (a.late ? ' is-late' : a.soon ? ' is-soon' : '')} data-action={a.key} onClick={() => openAction(a)}>
                    <b className="act-card-w">{a.what}</b>
                    <span className="act-card-m">{a.priority && <PriorityPill priority={a.priority} />}{[whose(a), every ? a.project?.name ?? 'No project' : '', a.where].filter(Boolean).join(' · ')}</span>
                    <span className="act-card-f"><span>{a.who || 'nobody yet'}</span>{a.completed ? <>Done{a.finishedOn ? ` · ${a.finishedOn}` : ''}</> : <WhenPill a={a} />}</span>
                  </button>
                ))}
                {!(g?.rows.length) && <p className="sub act-col-empty">None</p>}
              </section>
            );
          })}
        </div>
      )}
      {(completed || view !== 'board') && groups.map(g => (
        <Fold need key={g.key || 'none'} id={`act-${view}-${g.key || 'none'}`} title={g.label} start={g.rows.length <= 8}
          says={<>{g.rows.length} {completed ? 'completed' : 'open'}{g.late ? <> · <b className="act-late">{g.late} late</b></> : null}{view === 'person' && g.key && (
            <> · <button type="button" className="cw-link act-own" disabled={!!printing} onClick={e => { e.stopPropagation(); void paper(g.label); }} aria-label={`${g.label}’s actions on paper (PDF)`}>{printing === g.label ? 'Making…' : 'Their list'}</button></>
          )}</>}>
          <ul className="lt-rows">
            {g.rows.map(a => (
              <li key={a.key} className={'lt-li act-li' + (a.late ? ' is-late' : a.soon ? ' is-soon' : '')} data-action={a.key}>
                <button type="button" className="lt-row" onClick={() => openAction(a)}>
                  <b className="lt-what">{a.what}</b>
                  <span className="lt-says act-meta">
                    {a.priority && <PriorityPill priority={a.priority} />}
                    {[whose(a), every && view !== 'project' ? a.project?.name ?? 'No project' : '', a.kind, a.where, a.why].filter(Boolean).join(' · ')}
                  </span>
                  <span className="lt-where act-when">{view !== 'person' && <>{a.who || 'nobody yet'} · </>}{a.completed ? <>Done{a.finishedOn ? ` · ${a.finishedOn}` : ''}</> : <WhenPill a={a} />}</span>
                </button>
              </li>
            ))}
          </ul>
        </Fold>
      ))}
      {/* the list first (UI review #9, 10 December): the numbers fold under it, one line until opened */}
      <Fold id="act-numbers" title="The numbers" says="Open, late, this week, nobody yet, no date and done — shut on a phone">
        <LeanTiles tiles={actionTiles(read.rows, read.done, read.today)} className="act-tiles" />
      </Fold>
      <LeanClosing closing={closing} />
    </div>
  );
}
