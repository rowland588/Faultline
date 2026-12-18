import { listPaceTodos, listTestItems, loadPaceLines } from '../db';
import { outcomeLine, outcomeSources, saveOutcomePlan } from '../db/actionOutcome';
import {
  measureActionOutcome,
  earlierOutcomes,
  outcomePattern,
  OUTCOME_METRICS,
  outcomeScope,
  planFromNote,
  type OutcomePlan,
} from '../lib/actionOutcome';
import { customerKey } from '../lib/customers';
import { customerOfFolder } from '../colleague/lunaFolder';
import { anyone, mayEdit } from './access';
import { checkObject, ID } from './check';
import { handScope } from './hand';
import { scopedProject } from './projectWatch';
import type { CapCtx, Capability } from './types';

async function records(ctx: CapCtx) {
  const project = await scopedProject(ctx);
  if (!project.ok) return project;
  const scope = await handScope();
  const customer = customerKey(customerOfFolder(project.folder));
  const owners = scope.projectClients(project.id);
  if (
    (customer && (!owners.length || owners.some((c) => customerKey(c) !== customer))) ||
    !scope.project(project.id)
  )
    return { ok: false as const, why: 'Open the project in the current customer scope.' };
  const [tasks, notes, lines] = await Promise.all([
    listPaceTodos(project.id),
    listTestItems(project.id, { includeOutcomeLinks: true }),
    loadPaceLines(project.id),
  ]);
  return {
    ...project,
    tasks: tasks.filter((action) => {
      const line = outcomeLine(action, lines);
      return !line || (scope.line(line) && (!customer || customerKey(scope.lineClient(line)) === customer));
    }),
    notes,
    lines,
  };
}

export const actionOutcomes: Capability = {
  name: 'action_outcomes',
  title: 'Read measured action outcomes',
  kind: 'read',
  allowed: anyone,
  validate: (raw) => checkObject(raw, { actionId: ID('the action') }),
  async run(ctx, input: { actionId?: string }) {
    if (!ctx.conversationId && !input.actionId) {
      return { ok: true, says: 'Open the project to see its measured action outcomes.', refs: [] };
    }
    const r = await records(ctx);
    if (!r.ok) return r;
    const tasks = r.tasks.filter((a) => !input.actionId || input.actionId === a.id);
    if (input.actionId && !tasks.length)
      return { ok: false, why: 'That action is unavailable in this project.' };
    const actions = tasks.map((a) => {
      const lineId = outcomeLine(a, r.lines);
      const plan = planFromNote(r.notes.find((n) => n.id === outcomeScope(a.id)));
      const readings = plan && measureActionOutcome(a, plan, r.studies, lineId);
      const earlierMeasurements = earlierOutcomes(a,r.notes,r.studies,lineId);
      const acrossShifts = plan && readings && outcomePattern(plan.metric,readings,earlierMeasurements);
      const candidates = outcomeSources(a, r.studies, lineId).map((s) => ({
        id: s.id,
        file: s.facts.recoveryLoss.fileName,
        lossReasons: [
          ...new Set(s.facts.recoveryLoss.input.ledger?.map((v) => v.reasonCode || v.label) ?? []),
        ],
      }));
      return {
        id: a.id,
        action: a.what,
        owner: a.who || null,
        due: a.due || null,
        state: a.state,
        lineId,
        line: r.lines.find((l) => l.workspaceId === lineId)?.name,
        appliedOn: plan?.appliedOn ?? null,
        comparison: readings ?? { status: 'missing', summary: 'No measurement links recorded.' },
        earlierMeasurements, acrossShifts,
        candidates,
      };
    });
    const says =
      actions.length === 1
        ? actions[0].action +
          ' · ' +
          actions[0].comparison.summary + (actions[0].acrossShifts ? ' ' + actions[0].acrossShifts.summary : '') +
          ('limits' in actions[0].comparison ? ' ' + actions[0].comparison.limits.join(' ') : '')
        : actions.length
          ? 'Project action measurements and the saved shift sources available to compare.'
          : 'No actions recorded in this project.';
    return {
      ok: true,
      says,
      data: { actions },
      refs: tasks.map((a) => ({
        kind: 'action',
        id: a.id,
        label: a.what,
        href: '/actions?open=' + encodeURIComponent(a.id),
      })),
    };
  },
};

type LinkInput = OutcomePlan & { actionId: string };
export const linkActionOutcome: Capability = {
  name: 'link_action_outcome',
  title: 'Link shift measurements to an action',
  kind: 'write',
  validate: (raw) =>
    checkObject(raw, {
      actionId: ID('the project action', true),
      metric: { kind: 'enum', label: 'the metric', values: Object.keys(OUTCOME_METRICS), required: true },
      baselineId: ID('the baseline shift', true),
      followupId: ID('the follow-up shift'),
      ...Object.fromEntries(
        ['baselineDate', 'followupDate', 'appliedOn'].map((k) => [
          k,
          { kind: 'string' as const, label: k, max: 10, pattern: /^\d{4}-\d{2}-\d{2}$/ },
        ])
      ),
      ...Object.fromEntries(
        ['baselineProduct', 'followupProduct', 'lossReason'].map((k) => [
          k,
          { kind: 'string' as const, label: k, max: 120 },
        ])
      ),
    }),
  allowed: async (ctx, input: LinkInput) => {
    const r = await records(ctx);
    if (!r.ok || !r.tasks.some((a) => a.id === input.actionId))
      return { ok: false, why: 'This action is unavailable in the current project.' };
    return mayEdit(ctx, r.id);
  },
  async preview(ctx, input: LinkInput) {
    const r = await records(ctx);
    if (!r.ok) return r.why;
    const a = r.tasks.find((t) => t.id === input.actionId);
    if (!a) return 'Action unavailable.';
    const names = [input.baselineId, input.followupId]
      .filter(Boolean)
      .map((id) => r.studies.find((s) => s.id === id)?.facts.recoveryLoss?.fileName || 'unavailable shift');
    return `Link ${names.join(' and ')} to “${a.what}” for ${OUTCOME_METRICS[input.metric].label}?`;
  },
  async run(ctx, { actionId, ...plan }: LinkInput) {
    const r = await records(ctx);
    if (!r.ok) return r;
    const a = r.tasks.find((t) => t.id === actionId);
    if (!a) return { ok: false, why: 'Action unavailable.' };
    const access = await mayEdit(ctx, r.id);
    if (!access.ok) return access;
    const sources = outcomeSources(a, r.studies, outcomeLine(a, r.lines));
    if (
      ![plan.baselineId, ...(plan.followupId ? [plan.followupId] : [])].every((id) =>
        sources.some((s) => s.id === id)
      )
    )
      return { ok: false, why: 'Choose sources from this action’s line and project.' };
    const result = await saveOutcomePlan(r.id, actionId, plan, sources);
    return {
      ok: true,
      says: result.summary + ' ' + result.limits.join(' '),
      data: result,
      refs: [
        {
          kind: 'action',
          id: actionId,
          label: a.what,
          href: '/actions?open=' + encodeURIComponent(actionId),
        },
      ],
    };
  },
};
