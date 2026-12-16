import type { SupabaseClient } from "npm:@supabase/supabase-js@2";

type Schedule = { id: string; owner_id: string; rev: number };

/** True only for the transaction that committed this owner and period.
 * A failed feed, stale revision or duplicate must not announce a ready review. */
export async function prepareEdition(db: SupabaseClient, job: Schedule, period: string) {
  if (!job.owner_id || !Number.isSafeInteger(job.rev)) return false;
  const { data, error } = await db.rpc("luna_prepare_briefing", {
    p_job: job.id, p_owner: job.owner_id, p_rev: job.rev, p_period: period,
  });
  if (error) throw new Error("Could not prepare the scheduled review.");
  return data === true;
}
