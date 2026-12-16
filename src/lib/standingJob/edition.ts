import { supabase } from '../../cloud/client';
import { periodKey, saysLondon } from './schedule';
import type { StandingJobRow, StandingJobRunRow } from './types';

export function savedEdition(job: StandingJobRow, period: string) {
  return job.lastPeriodKey === period && job.lastStatus === 'Synced line briefing saved';
}

// A scheduled snapshot stays in the owner-only table. Do not copy it to the
// older customer-readable run store or substitute a fresh device calculation.
export async function readEdition(job: StandingJobRow, period: string, owner?: string): Promise<StandingJobRunRow | undefined> {
  if (!supabase || !owner || owner !== job.ownerId || !job.enabled || job.deletedAt ||
      job.scope.email || job.scope.problems === false || job.scope.picture === false) return;
  const { data, error } = await supabase.from('luna_briefing_editions')
    .select('job_id,owner_id,client,period_key,captured_at,digest')
    .eq('owner_id',owner).eq('job_id',job.id).eq('client',job.client).eq('period_key',period)
    .abortSignal(AbortSignal.timeout(6000)).maybeSingle();
  if (error || !data || data.owner_id !== owner || data.job_id !== job.id || data.client !== job.client ||
      data.period_key !== period || typeof data.digest !== 'string' || !data.digest.trim()) return;
  const at = Number(data.captured_at);
  if (!Number.isSafeInteger(at) || at <= 0 || periodKey(job.schedule,at) !== period) return;
  const title = (job.schedule === 'daily' ? 'Daily' : 'Weekly') + ' briefing — ' + job.client;
  const stamp = 'Synced lines and open problems checked ' + saysLondon(at) + ' London time.';
  const coverage = 'This is when Luna checked the records. The last shop-floor update is unknown. Device files and unsynced changes are excluded.';
  return {
    id: 'edition:' + job.id + ':' + period, jobId: job.id, periodKey: period, ownerId: owner, client: job.client,
    title, at, createdAt: at, updatedAt: at,
    digest: [title,stamp,data.digest,coverage].join('\n\n'),
    sections: [{title:stamp,lines:data.digest.split(/\n+/).filter(Boolean)}, {title:'Coverage',lines:[coverage]}],
  };
}
