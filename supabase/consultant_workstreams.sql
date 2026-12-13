-- Private consulting tracker, independent of projects, teams and line permissions.
-- Run ONCE. Safe to re-run. A revision protects against stale phone/laptop edits.
create table if not exists public.consultant_workstreams (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  customer text not null check (length(trim(customer)) between 1 and 300),
  title text not null check (length(trim(title)) between 1 and 120),
  plan jsonb not null check (plan ?& array['actions','history'] and jsonb_typeof(plan)='object' and jsonb_typeof(plan->'actions')='array' and jsonb_typeof(plan->'history')='array'),
  revision integer not null default 1 check (revision>0),
  updated_at timestamptz not null default now()
);
create unique index if not exists consultant_workstreams_names
  on public.consultant_workstreams(owner_id,customer,lower(trim(title)));
alter table public.consultant_workstreams enable row level security;
revoke all on public.consultant_workstreams from public,anon,authenticated;
grant select,insert(owner_id,customer,title,plan),update(title,plan,revision,updated_at)
on public.consultant_workstreams to authenticated;
drop policy if exists consultant_private on public.consultant_workstreams;
create policy consultant_private on public.consultant_workstreams for all to authenticated
  using ((select auth.uid())=owner_id) with check ((select auth.uid())=owner_id);
select policyname,cmd from pg_policies where schemaname='public' and tablename='consultant_workstreams';
