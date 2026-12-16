import { readEdition, savedEdition } from './edition';
import { buildWeeklyDigest, digestDataFor } from './digest';
import { periodKey, scheduleDue } from './schedule';
import type { StandingJobRow, StandingJobRunRow } from './types';
import { listStandingJobs, listStandingRuns, putStandingJob, putStandingRun } from '../../db/standingJobs';
import { saveDevicePreview, devicePreview } from '../../db/standingJobs';
import { now } from '../ids';
import { activeClientNow } from '../activeClient';
import { customerKey } from '../customers';

const shownKey = (jobId: string, period: string) => `faultline.standing.digest.${jobId}.${period}`;

export function digestAcked(jobId: string, periodKey: string): boolean {
  try { return localStorage.getItem(shownKey(jobId, periodKey)) === '1'; } catch { return false; }
}

export function ackDigest(jobId: string, periodKey: string): void {
  try { localStorage.setItem(shownKey(jobId, periodKey), '1'); } catch { /* private mode */ }
}

export interface PendingDigest { job: StandingJobRow; run: StandingJobRunRow; scheduled?: boolean }

async function jobsInUse(): Promise<StandingJobRow[]> {
  const jobs = (await listStandingJobs()).filter(job => job.enabled);
  if (!jobs.length) return [];
  const { archived } = await activeClientNow();
  return jobs.filter(job => !archived.has(customerKey(job.client)));
}

/** Jobs due for the customer in hand (or all enabled when client is ''). */
export async function dueStandingJobs(clientInHand: string, t = Date.now()): Promise<StandingJobRow[]> {
  const jobs = await jobsInUse();
  return jobs.filter(j => {
    if (clientInHand && customerKey(j.client) !== customerKey(clientInHand)) return false;
    return scheduleDue(j.schedule, j.lastPeriodKey, j.weekday, t, j.hour ?? 7, j.minute ?? 0);
  });
}

/** Build and store a run; update the job's last period. Pure facts only. */
export async function runStandingJob(job: StandingJobRow, t = Date.now(), owner?: string, deviceOnly = false): Promise<StandingJobRunRow> {
  const { archived } = await activeClientNow();
  if (archived.has(customerKey(job.client))) throw new Error('This customer is archived.');
  const period = periodKey(job.schedule, t);
  if (job.ownerId && job.ownerId !== owner) throw new Error('Wrong schedule owner.');
  if (!deviceOnly && savedEdition(job,period)) {
    const saved = await readEdition(job,period,owner);
    if (!saved) throw new Error('Scheduled briefing unavailable.');
    return saved;
  }
  const existing = (await listStandingRuns(job.id)).find(r => r.periodKey === period);
  const email = job.scope.email;
  const built = email?.message
    ? { title: email.subject || 'Scheduled message', text: email.message, sections: [{ title: 'Message', lines: [email.message] }] }
    : buildWeeklyDigest({ ...await digestDataFor(job.client, t), scope: job.scope, now: t, schedule: job.schedule });
  const run: StandingJobRunRow = {
    id: existing?.id ?? job.id + ':' + period,
    ownerId: job.ownerId,
    jobId: job.id,
    client: job.client,
    periodKey: period,
    at: t,
    title: built.title,
    digest: built.text,
    sections: built.sections,
    createdAt: existing?.createdAt ?? t,
    updatedAt: t,
  };
  // A private review or approved email body must never enter a customer-readable table.
  // The period is still open for the server when this is a device preview.
  if (job.ownerId) {
    await saveDevicePreview(run);
    return run;
  }
  await putStandingRun(run);
  await putStandingJob({ ...job, lastRunAt: t, lastPeriodKey: period, updatedAt: t });
  return run;
}

/** Due jobs for the customer, run each once per period on this device; also offers unacknowledged runs already made. */
export async function runDueStandingJobs(clientInHand: string, t = Date.now(), owner?: string): Promise<PendingDigest[]> {
  const jobs = (await jobsInUse()).filter(j => !clientInHand || customerKey(j.client) === customerKey(clientInHand));
  const out: PendingDigest[] = [];
  for (const job of jobs) {
    const period = periodKey(job.schedule, t);
    if (job.ownerId && job.ownerId !== owner) continue;
    if (savedEdition(job, period)) {
      if (digestAcked(job.id,period)) continue;
      const saved = await readEdition(job,period,owner).catch(() => undefined);
      if (saved) out.push({job,run:saved,scheduled:true});
      continue;
    }
    const preview = await devicePreview(job,period);
    if (preview) {
      out.push({job,run:preview});
      continue;
    }
    const existing = (await listStandingRuns(job.id)).find(r => r.periodKey === period && !r.deletedAt &&
      (!r.ownerId || r.ownerId === owner) && customerKey(r.client) === customerKey(job.client));
    const due = scheduleDue(job.schedule, job.lastPeriodKey, job.weekday, t, job.hour ?? 7, job.minute ?? 0);
    if (existing?.digest.trim()) {
      if (!job.ownerId && (job.lastPeriodKey !== period || job.lastRunAt !== existing.at)) await putStandingJob({ ...job, lastPeriodKey: period, lastRunAt: existing.at, updatedAt: now() });
      out.push({ job: { ...job, lastPeriodKey: period, lastRunAt: existing.at }, run: existing });
      continue;
    }
    if (!due && !existing) continue;
    const run = await runStandingJob(job, t, owner);
    out.push({ job: { ...job, lastPeriodKey: period, lastRunAt: t }, run });
  }
  return out;
}
