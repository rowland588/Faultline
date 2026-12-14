import { getDB, signalWrite } from './core';
import type { PaceLineRow, PaceTodoRow } from './rows';
import type { ToolStudy } from '../lib/study';
import {
  measureActionOutcome,
  outcomeScope,
  outcomeSignature,
  outcomeReviewId,
  planFromNote,
  validOutcomeDay,
  type OutcomePlan,
} from '../lib/actionOutcome';
import { listTestItems } from './testing';
import { listStudies } from './studies';

export const outcomeLine = (action: PaceTodoRow, lines: readonly PaceLineRow[]) =>
  action.workspaceId ||
  lines.find((l) => !l.deletedAt && l.projectId === action.projectId && l.id === action.lineId)?.workspaceId;

export type OutcomeSource = ToolStudy & {
  facts: ToolStudy['facts'] & { recoveryLoss: NonNullable<ToolStudy['facts']['recoveryLoss']> };
};

export function outcomeSources(action: PaceTodoRow, studies: readonly ToolStudy[], lineId?: string) {
  return studies.filter(
    (s): s is OutcomeSource =>
      !s.deletedAt &&
      !!s.facts.recoveryLoss &&
      !!lineId &&
      s.projectId === action.projectId &&
      s.workspaceId === lineId
  );
}
export async function readOutcomeInputs(projectId: string) {
  const [studies, notes] = await Promise.all([
    listStudies(projectId),
    listTestItems(projectId, { includeOutcomeLinks: true }),
  ]);
  return { studies, notes };
}
export async function saveOutcomePlan(
  projectId: string,
  actionId: string,
  plan: OutcomePlan,
  reviewedSources: readonly ToolStudy[]
) {
  const db = await getDB();
  const tx = db.transaction(['projects', 'pace_todos', 'pace_ppm', 'studies', 'test_items'], 'readwrite');
  try {
    const [project, action, lines, before, after, previous] = await Promise.all([
      tx.objectStore('projects').get(projectId),
      tx.objectStore('pace_todos').get(actionId),
      tx.objectStore('pace_ppm').getAll(),
      tx.objectStore('studies').get(plan.baselineId),
      plan.followupId ? tx.objectStore('studies').get(plan.followupId) : undefined,
      tx.objectStore('test_items').get(outcomeScope(actionId)),
    ]);
    if (!project || project.deletedAt || project.archivedAt || action?.projectId !== projectId)
      throw new Error('This action is unavailable in the active project.');
    const line = outcomeLine(action, lines);
    const matches = (s?: ToolStudy) =>
      !!s &&
      !!line &&
      s.workspaceId === line &&
      s.projectId === projectId &&
      !s.deletedAt &&
      !!s.facts.recoveryLoss;
    if (!matches(before) || (plan.followupId && !matches(after)))
      throw new Error('Choose saved shifts from this action’s project and production line.');
    if (plan.baselineId === plan.followupId)
      throw new Error('The baseline and follow-up must be different shifts.');
    if (plan.metric === 'loss_rate' && !plan.lossReason?.trim())
      throw new Error('Choose the exact loss reason to measure.');
    for (const day of [plan.baselineDate, plan.followupDate, plan.appliedOn])
      if (day && !validOutcomeDay(day)) throw new Error('Enter a valid production or implementation date.');
    for (const source of [before, after]) {
      if (!source) continue;
      const reviewedSource = reviewedSources.find((s) => s.id === source.id);
      if (outcomeSignature(reviewedSource, plan) !== outcomeSignature(source, plan)) {
        throw new Error(
          'A shift changed during this review. Reopen the measurements to see its current figures.'
        );
      }
    }
    const reviewed = {
      ...plan,
      baselineFile: before?.facts.recoveryLoss?.fileName,
      followupFile: after?.facts.recoveryLoss?.fileName,
      baselineSignature: outcomeSignature(before, plan),
      followupSignature: outcomeSignature(after, plan),
    };
    const at = Date.now();
    const stored = {
      id: outcomeScope(actionId),
      testId: outcomeScope(actionId),
      projectId,
      kind: 'note' as const,
      what: 'Measurement links for ' + action.what,
      note: JSON.stringify(reviewed),
      sort: at,
      createdAt: previous?.createdAt ?? at,
      updatedAt: at,
    };
    if (previous && (previous.projectId !== projectId || previous.testId !== stored.testId))
      throw new Error('This record belongs to different work.');
    if (!planFromNote(stored)) throw new Error('This measurement definition is invalid.');
    const items = tx.objectStore('test_items');
    const prior = planFromNote(previous);
    if (prior?.followupId && previous && outcomeReviewId(actionId, prior) !== outcomeReviewId(actionId, reviewed)) {
      const priorId = outcomeReviewId(actionId, prior);
      if (!(await items.getKey(priorId))) await items.put({ ...previous, id: priorId, updatedAt: at });
    }
    if (reviewed.followupId) {
      const reviewId = outcomeReviewId(actionId, reviewed);
      const replaced = (await items.get(reviewId)) ??
        (prior && outcomeReviewId(actionId, prior) === reviewId ? previous : undefined);
      if (replaced && (replaced.projectId !== projectId || replaced.testId !== stored.testId))
        throw new Error('This measurement belongs to different work.');
      const old = planFromNote(replaced);
      // A changed source is a new edition. Metadata-only edits and retries
      // still update one reading. Preserve the earlier inputs atomically.
      if (replaced && old && ((old.baselineSignature && old.baselineSignature !== reviewed.baselineSignature) ||
          (old.followupSignature && old.followupSignature !== reviewed.followupSignature))) {
        await items.add({ ...replaced, id: reviewId + ':prior:' + crypto.randomUUID(), updatedAt: at });
      }
      await items.put({ ...stored, id: reviewId });
    }
    await items.put(stored);
    await tx.done;
    signalWrite();
    return measureActionOutcome(
      action,
      reviewed,
      [before, after].filter((s): s is ToolStudy => !!s),
      line
    );
  } catch (error) {
    try {
      tx.abort();
    } catch {
      /* Already closed. */
    }
    await tx.done.catch(() => undefined);
    throw error;
  }
}
