-- Private, completed scheduled line and problem reviews. Run ONCE. Safe to re-run.
-- The older runs table is visible to other people with the same customer.
-- Do not put private reviews there or change existing sharing policies.
create table if not exists public.luna_briefing_editions (
  job_id text not null references public.standing_jobs(id) on delete cascade,
  period_key text not null,
  owner_id uuid not null references auth.users(id) on delete cascade,
  client text not null check (btrim(client) <> ''),
  captured_at bigint not null,
  digest text not null check (btrim(digest) <> ''),
  primary key (job_id, period_key)
);
alter table public.luna_briefing_editions enable row level security;
revoke all on public.luna_briefing_editions from public, anon, authenticated;
grant select on public.luna_briefing_editions to authenticated;
grant select, insert on public.luna_briefing_editions to service_role;
create index if not exists luna_briefing_owner on public.luna_briefing_editions(owner_id,client,captured_at desc);

drop policy if exists "read my active briefing" on public.luna_briefing_editions;
create policy "read my active briefing" on public.luna_briefing_editions for select to authenticated using (
  owner_id = (select auth.uid())
  and exists (
    select from public.standing_jobs j
    where j.id = job_id and j.owner_id = (select auth.uid())
      and j.client = luna_briefing_editions.client and j.enabled and j.deleted_at is null
      and j.kind = 'weekly_digest' and coalesce(j.scope->>'problems','true') = 'true'
      and coalesce(j.scope->>'picture','true') = 'true' and j.scope->'email' is null
  )
  and not exists (
    select from public.studies s
    where s.owner_id = (select auth.uid()) and s.tool = 'story' and s.deleted_at is null
      and lower(regexp_replace(btrim(s.agreed->'story'->>'client'), '\s+', ' ', 'g')) =
          lower(regexp_replace(btrim(luna_briefing_editions.client), '\s+', ' ', 'g'))
    having count(*) > 0 and bool_and(coalesce(jsonb_typeof(s.agreed->'story'->'archivedAt') = 'number',false))
  )
);

-- One owner, schedule revision and London period. The scheduler alone may call this.
-- Build from the same authorised, single-statement read as the synced line briefing.
-- No customer notes, chat history, uploads, or addresses are copied into notifications.
create or replace function public.luna_prepare_briefing(p_job text, p_owner uuid, p_rev bigint, p_period text)
returns boolean language plpgsql security invoker set search_path = '' as $$
declare
  j public.standing_jobs%rowtype;
  local_time timestamp := statement_timestamp() at time zone 'Europe/London';
  captured bigint := floor(extract(epoch from statement_timestamp())*1000);
  summary text;
begin
  select * into j from public.standing_jobs
   where id = p_job and owner_id = p_owner and rev = p_rev and enabled and deleted_at is null
     and kind = 'weekly_digest' and btrim(client) <> '' and scope->'email' is null
     and coalesce(scope->>'problems','true') = 'true' and coalesce(scope->>'picture','true') = 'true'
   for update;
  if not found or j.last_period_key = p_period or p_period is null
    or j.schedule not in ('daily','weekly')
    or local_time::time < make_time(coalesce(j.hour,7),coalesce(j.minute,0),0)
    or (j.schedule='weekly' and extract(isodow from local_time) <> j.weekday)
    or p_period <> to_char(local_time,case when j.schedule='weekly' then 'IYYY-"W"IW' else 'YYYY-MM-DD' end)
  then return false; end if;

  if exists (
    select from public.studies s
    where s.owner_id = p_owner and s.tool = 'story' and s.deleted_at is null
      and lower(regexp_replace(btrim(s.agreed->'story'->>'client'), '\s+', ' ', 'g')) =
          lower(regexp_replace(btrim(j.client), '\s+', ' ', 'g'))
    having count(*) > 0 and bool_and(coalesce(jsonb_typeof(s.agreed->'story'->'archivedAt') = 'number',false))
  ) then return false; end if;

  summary := public.luna_mail_line_briefing(p_owner,j.client);
  -- A missing source is not a report of zero losses. Leave this period open for retry.
  if summary is null or summary !~ '^Active lines \([1-9][0-9]*\): ' then return false; end if;

  insert into public.luna_briefing_editions(job_id,period_key,owner_id,client,captured_at,digest)
  values (j.id,p_period,p_owner,j.client,captured,summary)
  on conflict (job_id,period_key) do nothing;
  if not found then return false; end if;

  update public.standing_jobs set last_period_key=p_period, last_run_at=captured,
    last_status='Synced line briefing saved', updated_at=greatest(updated_at+1,captured)
    where id=j.id and owner_id=p_owner;
  if not found then raise exception 'Could not record scheduled review'; end if;
  return true;
end $$;
revoke all on function public.luna_prepare_briefing(text,uuid,bigint,text) from public, anon, authenticated;
grant execute on function public.luna_prepare_briefing(text,uuid,bigint,text) to service_role;
select to_regclass('public.luna_briefing_editions') as editions,
       to_regprocedure('public.luna_prepare_briefing(text,uuid,bigint,text)') as preparation;
