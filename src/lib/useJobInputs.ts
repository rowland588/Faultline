/* EVERY JOB, READ THE WAY ITS OWN METHOD READS IT — what lib/portfolio is
 * worked from. The control room (ui/JobsBoard) reads every job with it; a
 * line's page (screens/ProductionLineScreen) reads the jobs on that line with
 * it, so a job's verdict on the line's page is the control room's own, never
 * a second opinion (FLOW-AUDIT.md, 10). Moved here from ui/JobsBoard, where
 * it was the board's alone. */
import { isMethodAnswer } from './methodSheet';
import { useEffect, useState } from 'react';
import type { Case, Project, Workspace } from '../types';
import type { ToolStudy } from './study';
import type { Placed } from './activeClient';
import { belongsTo } from './fishbone';
import { inProject } from '../db/projects';
import {
  listAssets, listMaterials, listPrograms, listStudies, listTestItems, listTests, listPaceTodos, listTargets, listReadings,
  loadPaceLines, onDataChange, listTreeNodes, listWorkspaces, listAllStandards, type PaceTodoRow,
} from '../db';
import { bindSources, treeStanding, withTrackerRows } from './treeBind';
import { stepAction } from './actions';
import { planModel } from './planModel';
import { gapOf, lineSeries } from './measures';
import { loadProblems, viewsOf } from './useProblems';
import { currentLosses, lossCardLine, studyHref } from './studyLinks';
import { linesOnTarget } from './onTarget';
import { todayISO } from './weeks';
import { problemCheckOf, sixmProblemOf, type JobInput, type PacedActionInput, type PacedInput, type SixMProblem } from './portfolio';

export interface JobInputs { gate: JobInput[]; paced: PacedInput[] }

/** EVERY PROJECT, READ ONCE — the read the hook below keeps fresh; also what AI Mode's capabilities read with (src/capabilities),
 *  so a capability says what the page says. */
export async function loadJobInputs(
  projects: readonly Project[],
  snapshot?: { workspaces: Workspace[]; todos: PaceTodoRow[] },
): Promise<JobInputs> {
  const gateProjects = projects.filter(p => planModel(p) === 'commissioning');
  const pacedProjects = projects.filter(p => planModel(p) === 'board' || planModel(p) === 'tree');
  /* the line standards a program's Line capacity criterion is read from — one read, every gate's */
  const standards = gateProjects.length ? listAllStandards() : [];
  const gates = Promise.all(gateProjects.map(async project => {
    const [tests, items, assets, materials, programs, studies, shared] = await Promise.all([
      listTests(project.id), listTestItems(project.id), listAssets(project.id),
      listMaterials(project.id), listPrograms(project.id), listStudies(project.id), standards,
    ]);
    return { project, tests, items, assets, materials, programs, studies, standards: shared };
  }));
  const names = Promise.resolve(snapshot?.workspaces ?? (pacedProjects.length ? listWorkspaces() : []))
    .then(rows => new Map(rows.map(w => [w.id, w.name])));
  const boards = Promise.all(pacedProjects.map(async (project): Promise<PacedInput> => {
    const [steps, rawLines, targets, readings, items, materials, programs, studies, factoryName] = await Promise.all([
      snapshot ? snapshot.todos.filter(inProject(project.id)) : listPaceTodos(project.id),
      loadPaceLines(project.id), listTargets(project.id), listReadings(project.id), listTestItems(project.id),
      /* What it waits on — late here is late on the job (lib/portfolio pacedOwed). */
      listMaterials(project.id), listPrograms(project.id), listStudies(project.id), names,
    ]);
    /* a line of Your factory is said by the factory's name here as the rail
       says it — never the job's copy of it (docs/UPGRADE-AUDIT.md C9) */
    const lines = rawLines.map(l => ({ ...l, name: (l.workspaceId && factoryName.get(l.workspaceId)) || l.name }));
    // The same call the project's own page makes, so the row and the page agree.
    const series = lines.map(l => lineSeries(project.measures ?? [], project.periods ?? [], targets, readings, l.id));
    /* A lever tree job's tree, drawn the way the tree and the report draw
       it — board rows hung in, and a box bound to a number in that
       number's colour — so the row cannot say something the tree does not. */
    const tree = planModel(project) === 'tree'
      ? treeStanding(withTrackerRows(await listTreeNodes(project.id), bindSources(
        steps.map(s => stepAction(s, lines)), steps, lines,
        { measures: project.measures ?? [], periods: project.periods ?? [], targets, readings })))
      : undefined;
    /* A 6M job's problems, read by the engine its fishbone and its client
       report read them with — the phase is phaseOf's, not worked out here —
       and each line against its target in the report's own sentence. */
    let problems: SixMProblem[] | undefined;
    let gaps: PacedInput['gaps'];
    let losses: PacedInput['losses'];
    if (planModel(project) === 'board') {
      const day = todayISO();
      // Fishbones use the stored project lines, before display names are substituted.
      const loaded = await loadProblems(project.id, {
        projectId: project.id, lines: rawLines, steps, materials, programs, targets, readings, studies,
      }).catch(() => null);
      problems = loaded
        ? viewsOf(loaded, project.id, undefined, Date.parse(`${day}T23:59:59`)).map(sixmProblemOf)
        : undefined;
      gaps = (project.measures ?? []).length
        ? lines.map((l, i) => ({ lineId: l.id, line: l.name, ...gapOf(l.name, series[i]) }))
        : [];
      /* each line's latest shift counted (tool 7), read from the same
         stops and cost model its fishbone reads */
      losses = loaded ? lines.flatMap(l => {
        const cur = l.workspaceId ? currentLosses(loaded.data.studies, l.workspaceId) : undefined;
        const said = cur ? lossCardLine(cur, { observations: loaded.data.observations, workspaces: loaded.data.workspaces }) : undefined;
        return cur && said ? [{ lineId: l.id, line: l.name, ...said, href: studyHref(cur) }] : [];
      }) : [];
    }
    return {
      project, steps, lines, notes: items.filter(i => i.kind === 'note' && !isMethodAnswer(i.testId)), tree, problems, gaps, losses, materials, programs, studies,
      atTarget: series.filter(x => x?.meeting === true).length,
      judged: series.filter(x => x?.meeting != null).length,
      /* Are its lines on target? — the answer its front page leads with. */
      onTarget: linesOnTarget(lines.map((l, i) => ({ name: l.name, series: series[i] }))),
    };
  }));
  const [gate, paced] = await Promise.all([gates, boards]);
  return { gate, paced };
}

export interface ActionInputs { gate: JobInput[]; paced: PacedActionInput[] }

/** A briefing needs the actions owed, not a new analysis of each problem.
 * Keep commissioning's full reader. Boards and trees still owe materials,
 * programs and log checks. Only boards can also owe a closed case's check. */
export async function loadActionInputs(
  projects: readonly Project[],
  snapshot: { todos: PaceTodoRow[]; checks: readonly Case[]; studies?: readonly ToolStudy[] },
  keep: (record: Placed) => boolean,
): Promise<ActionInputs> {
  const gates = loadJobInputs(projects.filter(p => planModel(p) === 'commissioning'));
  const checks = snapshot.checks.filter(c => c.deletedAt == null && c.status === 'closed' && c.hold && keep(c));
  const legacy = checks.some(c => !c.projectId);
  const boards = projects.filter(p => planModel(p) === 'board' || planModel(p) === 'tree');
  const paced = Promise.all(boards.map(async (project): Promise<PacedActionInput> => {
    const board = planModel(project) === 'board';
    // Line recovery requires an explicit project. Older ordinary boards can
    // inherit a check through a factory line, using the fishbone's own rule.
    const inherit = board && legacy && project.programKey !== 'line-recovery';
    const [materials, programs, studies, lines] = await Promise.all([
      listMaterials(project.id), listPrograms(project.id),
      snapshot.studies ?? listStudies(project.id),
      inherit ? loadPaceLines(project.id) : [],
    ]);
    return {
      project, steps: snapshot.todos.filter(inProject(project.id)),
      materials, programs: programs.filter(keep),
      studies: studies.filter(s => s.projectId === project.id && !s.deletedAt && keep(s)),
      problems: board ? checks.filter(c => belongsTo(c, project.id, lines)).map(problemCheckOf) : [],
    };
  }));
  const [{ gate }, actions] = await Promise.all([gates, paced]);
  return { gate, paced: actions };
}

/** Every project, read the way its own method reads it. `null` until read. */
export function useJobInputs(projects: Project[]): JobInputs | null {
  const [loaded, setLoaded] = useState<{ ids: string; inputs: JobInputs } | null>(null);
  const ids = projects.map(p => `${p.id}:${p.updatedAt}`).join('|');
  useEffect(() => {
    let live = true;
    let revision = 0;
    let timer: number | undefined;
    const load = async () => {
      const current = ++revision;
      const read = await loadJobInputs(projects);
      if (live && current === revision) setLoaded({ ids, inputs: read });
    };
    void load();
    /* Anything written anywhere — here, or synced from the phone — redraws
       the board a moment later. Bursts collapse into one load. */
    const off = onDataChange(() => { window.clearTimeout(timer); timer = window.setTimeout(() => void load(), 250); });
    return () => { live = false; window.clearTimeout(timer); off(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `ids` is the projects, keyed by what can change
  }, [ids]);
  return loaded?.ids === ids ? loaded.inputs : null;
}
