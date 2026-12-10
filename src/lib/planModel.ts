/* WHICH PLAN A PROJECT RUNS ON.
 *
 * Three, and exactly one each. They are not features to switch on beside each
 * other — they are three different answers to "what are we doing and why", and
 * a project that showed all three would be a project whose team has not decided:
 *
 *   board         6M — a running line made to perform better: the gap to its
 *                 target, the problem behind it traced on the fishbone's six
 *                 bones (People, Machine, Method, Material, Measurement,
 *                 Environment) to a root, countermeasures on the board, proof
 *                 on the same number, and holding (docs/SIXM.md). The id stays
 *                 `board` because it is stored on devices and in the cloud.
 *   tree          one measurable outcome with a chain of conditions under it.
 *   commissioning STAGE GATE — new equipment taken through its gates: install
 *                 stages, tests against what was agreed, fixes, what it waits
 *                 on, handover. The id stays `commissioning` because it is
 *                 stored on devices and in the cloud; what people SEE is
 *                 "Stage gate". Rowland: "commissioning was just the part I was
 *                 in at the moment in time ... we have these gated processes —
 *                 the wording commissioning is not really the correct wording."
 *                 Commissioning is one gate in the middle; the method is the
 *                 gates.
 *
 *   (A fourth, `flow` — a method of one's own written as data — was built
 *   from 18 October and deleted on 20 October with the method builder,
 *   never used: docs/DIRECTION.md.)
 *
 * Stored as two booleans on Project rather than one field, because both of them
 * already existed and shipped to devices; a third state is cheaper to add than
 * a migration is to get wrong. This module is the only place that turns those
 * booleans into the answer, so nothing else has to know that.
 */
import type { Project } from '../types';
import { methodByKey } from './methods';

export type PlanModel = 'board' | 'tree' | 'commissioning';

type Held = Pick<Project, 'leverTree' | 'commissioning' | 'method'>;

export const planModel = (p: Held): PlanModel =>
  p.method ? (p.method === 'stage-gate' ? 'commissioning' : 'board')
    : p.commissioning ? 'commissioning' : p.leverTree ? 'tree' : 'board';

/** The patch that switches a project to a model, clearing the others — the one
 *  write that keeps "exactly one" true. */
export const setPlanModel = (m: PickedModel): Pick<Project, 'leverTree' | 'commissioning'> => ({
  leverTree: m === 'tree' || undefined,
  commissioning: m === 'commissioning' || undefined,
});

/** UNDO A SWITCH (HUNT 31): the patch that puts a project back exactly as it
 *  ran before — the two stored flags as they were, so switching and switching
 *  back is a round trip, and nothing else on the project is touched. */
export const switchBack = (before: Pick<Project, 'leverTree' | 'commissioning'>): Pick<Project, 'leverTree' | 'commissioning'> => ({
  leverTree: before.leverTree || undefined,
  commissioning: before.commissioning || undefined,
});

/* THE THREE METHODS, DEFINED ONCE. Rowland: "I've built three individual
   project methods ... I want to be able to use this in multiple business
   scenarios." Each is a different way of running a project, and each is
   defined by the same five things — the question it answers, when to reach
   for it, how it is organised, its rhythm, and what done means — so choosing
   one is a decision somebody can make on purpose, and a fourth method later is
   one more entry here, filled in the same way.

   Stage gate first because it is the one in use; nothing is pre-selected on
   the new-project form, because a default was how a site lead once got the
   wrong kind of project without noticing there was a choice. */
export interface Method {
  id: PlanModel;
  label: string;
  /** What the person is trying to DO, in their words — what a new project asks
   *  first. Rowland: the control room starts from the situation, and the
   *  method follows from it; nobody should have to know the method's name to
   *  start the right kind of change. */
  situation: string;
  /** One line — the question it answers. Also the setup switcher's line. */
  blurb: string;
  useWhen: string;
  organised: string;
  rhythm: string;
  done: string;
  /** What it prints. */
  document: string;
}

/** The methods a new project is offered — the three. */
export type PickedModel = PlanModel;

export const MODELS: (Method & { id: PickedModel })[] = [
  { id: 'board', label: 'Performance (6M)',
    situation: 'Find and fix what is holding a line back',
    blurb: 'What fault is costing the line, the root cause on the fishbone, and who is fixing it.',
    useWhen: 'Running lines — a gap, stops or rejects, tools to quantify, then 6M and Actions.',
    organised: 'Lines with owners · faults on program, machine or area · fishbone and countermeasures',
    rhythm: 'Weekly, on the line and in the meeting',
    done: 'At target, and holding',
    document: 'The fishbone · the 6M board · customer report' },
  { id: 'commissioning', label: 'Installation project',
    situation: 'New equipment — optional gates when you need them',
    blurb: 'Prove with programs and tests on the line; gates and handover only when the install needs them.',
    useWhen: 'Rare formal install — OEM, agreed tests, optional gate plan and handover date.',
    organised: 'Machines on the line · programs and tests · optional install stages and fixes',
    rhythm: 'At the line first; desk rhythm when gates are used',
    done: 'Proved on the line, handed over when agreed',
    document: 'Status report · programs report · test cards · optional install papers (legacy)' },
  { id: 'tree', label: 'Lever tree',
    situation: 'Hit a number by a date',
    blurb: 'What has to be true to reach this outcome, and is it being done?',
    useWhen: 'One defined outcome with a sponsor — a number to move, by a date.',
    organised: 'Outcome → levers → conditions → the work under each',
    rhythm: 'Monthly, with the sponsor',
    done: 'The outcome proved',
    document: 'The tree on one page · customer report' },
];

/** New project — the one card on the main screen (docs/FAULTLINE-FAULT-MODEL.md). */
export const PRIMARY_NEW_PROJECT_MODELS = MODELS.filter(m => m.id === 'board');

/** Optional install track — Details switcher and ?model=commissioning, not a peer card. */
export const OPTIONAL_INSTALL_MODEL = (() => {
  const m = MODELS.find(x => x.id === 'commissioning');
  if (!m) throw new Error('planModel: commissioning entry missing');
  return m;
})();

/** New project advanced + project Details (lever tree parked). */
export const NEW_PROJECT_MODELS = MODELS.filter(m => m.id !== 'tree');

/** Details switcher — keep lever tree only for projects already on it. */
export const setupProjectModels = (p: Held): typeof MODELS =>
  p.leverTree ? MODELS : NEW_PROJECT_MODELS;

export const methodOf = (p: Held): Method =>
  MODELS.find(m => m.id === planModel(p)) ?? MODELS[0];

/** The name used by factory lines, portfolio, assistants and papers when referring to a project. */
export function projectMethodLabel(p: Held & Pick<Project, 'programKey'>): string {
  if (p.programKey === 'line-recovery') return 'Line recovery · DMAIC';
  return methodByKey(p.method)?.name ?? methodOf(p).label;
}

/** Where a project of one kind is started: New job with it picked, on the
 *  line it came from (the front door, a line's page). */
export const startHref = (id: PickedModel, lineId?: string): string =>
  `/projects?new=1&model=${id}${lineId ? `&line=${encodeURIComponent(lineId)}` : ''}`;

/** A kind of project named in an address (?model=), or not. */
export const isPicked = (x: string | null | undefined): x is PickedModel => MODELS.some(m => m.id === x);
