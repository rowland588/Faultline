/* A PROJECT'S PROBLEMS, LIVE — the 6M method's data hook (docs/SIXM.md).
 *
 * Reads the problems (Cases) on a project or one of its lines, and everything
 * their fishbones are filled from, out of the stores that already hold it —
 * the lines' logs, the walk, the standards, the materials, the programs, the
 * measures and the board. Nothing new is stored but the Case itself.
 *
 * `loadProblems` is the same read without React, for the customer report. */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { Case, Observation, Workspace } from '../types';
import type { Cause, SixM } from './sixm';
import type { ProblemsApi, ProblemView } from './problems';
import {
  loadPaceLines, projectWorkspaceIds, getPaceWorkspaceId, setPaceWorkspaceId,
  createWorkspace, getWorkspace, getProject, listObservations, listStandards, listStandardsForLine, listStudies, listMaterials,
  listPrograms, listTargets, listReadings, listPaceTodos, listProjectCases, addCase, patchCase,
  onDataChange, getSnag, takeRegisterProblem, type PaceLineRow, type PaceTodoRow,
} from '../db';
import { inProject } from '../db/projects';
import { projectLineWorkspace } from './lines';
import { ignoreLineCancellation } from './factoryLineChoice';
import { loadWalkSnags } from './useWalkSnags';
import { stepAction } from './actions';
import { uid, now } from './ids';
import { todayISO } from './weeks';
import type { SixMProblem } from './snagsReport';
import {
  belongsTo, buildView, causeFromOldWhys, fishboneData, lineOf, scopeMsWeek,
  type Countermeasure, type FishboneData, type FishNote,
} from './fishbone';

/** A step on the board as a countermeasure: the board's own shape, plus the
 *  cause it is for, what it should change and the day it was done. */
export function countermeasureOf(s: PaceTodoRow, lines: PaceLineRow[], today = todayISO()): Countermeasure {
  return {
    ...stepAction(s, lines, today),
    ...(s.causeRef ? { causeRef: s.causeRef } : {}),
    ...(s.expect ? { expect: s.expect } : {}),
    ...(s.expectPct != null ? { expectPct: s.expectPct } : {}),
    ...(s.doneOn ? { doneOn: s.doneOn } : {}),
  };
}

export interface LoadedProblems {
  /** Every problem on the project, newest first — new ones and legacy Cases. */
  cases: Case[];
  data: FishboneData;
}

type BoardInputs = Pick<FishboneData, 'lines' | 'studies' | 'materials' | 'programs' | 'targets' | 'readings'> & {
  projectId: string;
  steps: PaceTodoRow[];
};

/** Everything a project's fishbones read, in one go. */
export async function loadProblems(projectId: string, board?: BoardInputs): Promise<LoadedProblems> {
  // Reuse only this project's inputs from the same board read. A legacy
  // next step can belong to the default project without naming it.
  const shared = board?.projectId === projectId && board.steps.every(inProject(projectId)) &&
    [board.lines, board.studies, board.materials, board.programs, board.targets, board.readings]
      .every(rows => rows.every(row => row.projectId === projectId)) ? board : undefined;
  const [lines, project, walkIds] = await Promise.all([
    shared?.lines ?? loadPaceLines(projectId), getProject(projectId), projectWorkspaceIds(projectId),
  ]);
  const recovery = project?.programKey === 'line-recovery';
  const lineWs = lines.flatMap(l => (l.workspaceId ? [l.workspaceId] : []));
  const wsIds = [...new Set([...walkIds, ...lineWs])];
  const [obs, workspaces, snags, standards, studies, materials, programs, targets, readings, steps, cases] = await Promise.all([
    Promise.all(wsIds.map(id => listObservations(id))).then(x => x.flat() as Observation[]),
    Promise.all(lineWs.map(id => getWorkspace(id))).then(x => x.filter((w): w is Workspace => !!w)),
    loadWalkSnags(projectId),
    /* the job's standards and its lines' own — a Line capacity worked out on
       the line with no job is the line's capacity the job reads (lib/fishbone
       lineCapacityOf; flow audit #8) */
    Promise.all([listStandards(projectId), ...lineWs.map(id => listStandardsForLine(id))])
      .then(x => [...new Map(x.flat().map(st => [st.id, st])).values()]),
    shared?.studies ?? listStudies(projectId),
    shared?.materials ?? listMaterials(projectId),
    shared?.programs ?? listPrograms(projectId),
    shared?.targets ?? listTargets(projectId),
    shared?.readings ?? listReadings(projectId),
    shared?.steps ?? listPaceTodos(projectId),
    // Recovery work starts with an explicit project. Legacy line-only cases live on the factory line.
    listProjectCases(projectId, recovery ? [] : lineWs),
  ]);
  const today = todayISO();
  const lineOfWs = (ws: string) => lines.find(l => l.workspaceId === ws)?.id;
  const notes: FishNote[] = [
    ...steps.flatMap(s => {
      const text = [s.notes, s.outcome].filter(Boolean).join(' — ');
      return text ? [{ text, kind: 'action' as const, ref: s.id, ...(s.lineId ? { lineId: s.lineId } : {}) }] : [];
    }),
    ...snags.flatMap(s => {
      const lineId = lineOfWs(s.wsId);
      return s.what ? [{ text: s.what, kind: 'snag' as const, ref: s.id, ...(lineId ? { lineId } : {}) }] : [];
    }),
  ];
  return {
    cases: cases.filter(c => belongsTo(c, projectId, lines)),
    data: fishboneData({
      lines, observations: obs, workspaces, snags,
      standards: recovery ? standards.filter(s => !s.projectId || s.projectId === projectId) : standards,
      studies, materials, programs,
      measures: project?.measures ?? [], periods: project?.periods ?? [], targets, readings,
      actions: steps.map(s => countermeasureOf(s, lines, today)),
      notes,
    }),
  };
}

/** The problems as views — on one line when a line is asked for. */
export function viewsOf(loaded: LoadedProblems, projectId: string, lineId?: string, today = Date.now()): ProblemView[] {
  return loaded.cases
    .filter(c => belongsTo(c, projectId, loaded.data.lines, lineId))
    .map(c => buildView(c, loaded.data, today));
}

/** The drill path a new problem saves, so the older Case screens (and the
 *  Analyse screen it can open) see the same slice the fishbone does. */
function pathOf(source: Case['source'], lines: PaceLineRow[], lineId?: string): Case['path'] {
  if (!source) return [];
  if (source.kind === 'constraint') {
    const st = lines.find(l => l.id === lineId)?.capacity?.stations.find(s => s.id === source.station || s.name === source.station);
    const asset = st?.asset?.trim() || st?.name || source.asset;
    return asset ? [{ dimension: 'asset', value: asset }] : [];
  }
  if (source.kind === 'gap') return [];
  return [
    ...(source.asset ? [{ dimension: 'asset' as const, value: source.asset }] : []),
    ...(source.category ? [{ dimension: 'category' as const, value: source.category }] : []),
    ...(source.subcategory ? [{ dimension: 'subcategory' as const, value: source.subcategory }] : []),
  ];
}

/** The workspace a new problem lives in: its line's (made on first use and
 *  written onto the line, as the line's walk does), else the project's own. */
async function workspaceFor(projectId: string, line?: PaceLineRow): Promise<string> {
  if (line) return projectLineWorkspace(projectId, line.id);
  const existing = await getPaceWorkspaceId(projectId);
  if (existing) return existing;
  const p = await getProject(projectId);
  const ws = await createWorkspace(p?.name ? `${p.name} — line walk` : 'Line walk', 'food-packing');
  await setPaceWorkspaceId(ws.id, projectId);
  return ws.id;
}

/** Open a problem: on its line, with the head it was taken from and the
 *  baseline its scope has carried over the last four full weeks. */
async function draftProblem(projectId: string, o: { title: string; lineId?: string; source: Case['source'] }): Promise<Case> {
  const lines = await loadPaceLines(projectId);
  const line = o.lineId ? lines.find(l => l.id === o.lineId) : undefined;
  const workspaceId = await workspaceFor(projectId, line);
  const t = now();
  const draft: Case = {
    id: uid(), workspaceId, title: o.title.trim() || 'Untitled problem',
    path: pathOf(o.source, lines, line?.id), baselineMsWeek: 0, status: 'open', openedAt: t, updatedAt: t,
    projectId, ...(line ? { lineId: line.id } : {}), ...(o.source ? { source: o.source } : {}), causes: [],
  };
  if (o.source?.kind !== 'gap') {
    const { data } = await loadProblems(projectId);
    draft.baselineMsWeek = Math.round(scopeMsWeek(draft, data, t));
  }
  return draft;
}

export async function createProblem(projectId: string, o: { title: string; lineId?: string; source: Case['source'] }): Promise<Case> {
  const problem = await draftProblem(projectId, o);
  await addCase(problem);
  return problem;
}

/** A PROBLEM SEEN ON THE FLOOR MADE THE HEAD OF A FISH (FLOW-AUDIT #13: "a
 *  problem seen on the floor cannot become the head of the fish ... today it
 *  means typing the problem again"). From the register's "Find the root
 *  cause ›", or picked under Something seen on the fishbone's Open a problem:
 *  a 6M problem opened on the job's line in the register problem's words, its
 *  source what was seen and the problem it was. The register problem is
 *  closed as taken to 6M — for that job, said on its journey — so it is
 *  listed once, as the 6M problem with where it is on its way. Returns the
 *  6M problem and the undo; nothing when the problem is not here. */
export async function problemFromRegister(snagId: string, projectId: string, lineId: string | undefined, job: string): Promise<{ problem: Case; undo: () => Promise<void> } | undefined> {
  const before = await getSnag(snagId);
  if (!before || before.deletedAt || before.archivedAt || before.caseId || before.status === 'closed') return undefined;
  const target = await getProject(projectId);
  const problem = await draftProblem(projectId, { title: before.problem, lineId, source: {
    kind: 'observed', snag: snagId,
    ...(before.targetCategory?.trim() ? { category: before.targetCategory.trim() } : {}),
    ...(before.targetSubcategory?.trim() ? { subcategory: before.targetSubcategory.trim() } : {}),
    ...(before.targetAsset?.trim() ? { asset: before.targetAsset.trim() } : {}),
  } }).catch(ignoreLineCancellation);
  if (!problem) return;
  return takeRegisterProblem(snagId, problem, job, target?.programKey === 'line-recovery');
}

/** A 6M JOB'S PROBLEMS AS THE REGISTER LISTS THEM (FLOW-AUDIT #2: "the 6M
 *  problems are on no line page and in no register") — each with where it is
 *  on its way, the factory line it is on and its job's line, and the register
 *  problem it was taken from. The same views the fishbone draws. */
export async function sixMProblemsOf(projectId: string, today = Date.now()): Promise<SixMProblem[]> {
  const loaded = await loadProblems(projectId);
  return viewsOf(loaded, projectId, undefined, today).map(v => {
    const line = lineOf(v.problem, loaded.data.lines);
    const ws = line?.workspaceId ?? v.problem.workspaceId;
    return {
      id: v.problem.id, title: v.problem.title, open: v.problem.status === 'open', phase: v.phase, openedAt: v.problem.openedAt,
      ...(ws ? { workspaceId: ws } : {}), ...(line ? { jobLineId: line.id } : {}),
      ...(v.problem.source?.snag ? { fromSnagId: v.problem.source.snag } : {}),
    };
  });
}

/** Add a cause, or change one — merged into the list by id. */
export const saveCauseOn = (problemId: string, cause: Cause) => patchCase(problemId, c => {
  const list = c.causes ?? [];
  const i = list.findIndex(x => x.id === cause.id);
  return { ...c, causes: i < 0 ? [...list, cause] : list.map((x, j) => (j === i ? cause : x)) };
});
export const removeCauseFrom = (problemId: string, causeId: string) =>
  patchCase(problemId, c => ({ ...c, causes: (c.causes ?? []).filter(x => x.id !== causeId) }));
/** A Case's old five whys put on a bone: one cause added (lib/fishbone
 *  causeFromOldWhys) and Case.whys cleared in the SAME write, so the chain is
 *  never on the screen twice and never half-moved. Read from the live row, so
 *  a chain another device has already moved is not moved again. */
export const putOldWhysOnBone = (problemId: string, m: SixM, by?: string) => patchCase(problemId, c => {
  const cause = causeFromOldWhys(c.whys ?? [], m, { newId: uid, at: now(), by });
  return cause ? { ...c, causes: [...(c.causes ?? []), cause], whys: undefined } : c;
});
/** Closed with the check that keeps the gain; with no check given, any check
 *  it already had stays. */
export const closeProblem = (problemId: string, hold?: Case['hold']) =>
  patchCase(problemId, c => ({ ...c, status: 'closed', closedAt: now(), hold: hold ?? c.hold }));
/** The day it was closed, put right (Rowland, 6 October: "I make mistakes").
 *  Midday that day, so no time zone moves it a day either way. */
export const closedProblemOn = (problemId: string, iso: string) => patchCase(problemId, c => {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  return m && c.status === 'closed' ? { ...c, closedAt: new Date(+m[1], +m[2] - 1, +m[3], 12).getTime() } : c;
});
export const reopenProblem = (problemId: string) =>
  patchCase(problemId, c => ({ ...c, status: 'open', closedAt: undefined }));
/** THE PROBLEM IN BETTER WORDS — the head of the fish, changed where it sits
 *  (the audit's bar 2: every record's words changed where it is opened). Its
 *  causes, countermeasures and where it was taken from stay as they are; an
 *  empty title is never written. */
export const retitleProblem = (problemId: string, title: string) => {
  const t = title.trim();
  return patchCase(problemId, c => (t && t !== c.title ? { ...c, title: t } : c));
};
/** The hold check was looked at today. */
export const checkedProblem = (problemId: string) =>
  patchCase(problemId, c => (c.hold ? { ...c, hold: { ...c.hold, lastChecked: todayISO() } } : c));

/** The 6M problems on a project — or on one of its lines — as views, kept
 *  live: anything written anywhere re-reads them (debounced). `data` is what
 *  the views were built from, so a screen can read more off the same stops
 *  (lib/fishbone factsOf, startingWhys) without loading them a second time. */
export function useProblems(projectId: string, lineId?: string): ProblemsApi & { data: FishboneData | null } {
  const [loaded, setLoaded] = useState<LoadedProblems | null>(null);
  const [loading, setLoading] = useState(true);
  const timer = useRef<number | undefined>(undefined);

  const refresh = useCallback(async () => {
    try {
      const next = await loadProblems(projectId);
      setLoaded(next);
    } finally {
      setLoading(false);
    }
  }, [projectId]);

  useEffect(() => {
    let alive = true;
    setLoading(true);
    const run = () => { if (alive) void refresh(); };
    run();
    const off = onDataChange(() => {
      window.clearTimeout(timer.current);
      timer.current = window.setTimeout(run, 300);
    });
    return () => { alive = false; off(); window.clearTimeout(timer.current); };
  }, [refresh]);

  /* Worked to the end of today, and re-worked when the day changes even if
     nothing is written — "late" and the weeks move on their own. */
  const day = todayISO();
  const problems = useMemo(
    () => (loaded ? viewsOf(loaded, projectId, lineId, Date.parse(`${day}T23:59:59`)) : []),
    [loaded, projectId, lineId, day],
  );

  const mustExist = (r: Case | undefined, id: string) => { if (!r) throw new Error(`No problem ${id}`); };

  return {
    problems,
    loading,
    data: loaded?.data ?? null,
    create: o => createProblem(projectId, { ...o, lineId: o.lineId ?? lineId }),
    saveCause: async (problemId, cause) => { mustExist(await saveCauseOn(problemId, cause), problemId); },
    removeCause: async (problemId, causeId) => { mustExist(await removeCauseFrom(problemId, causeId), problemId); },
    close: async (problemId, hold) => { mustExist(await closeProblem(problemId, hold), problemId); },
    reopen: async problemId => { mustExist(await reopenProblem(problemId), problemId); },
    checked: async problemId => { mustExist(await checkedProblem(problemId), problemId); },
  };
}
