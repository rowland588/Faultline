-- Private return points only. No customer records, issued documents or actions.
create table public.luna_return_points (
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  customer text not null check(length(customer) between 1 and 300),
  channel text not null check(channel in ('work','chat')),
  thread text not null check(length(thread) between 1 and 160),
  token uuid not null,
  payload json not null check(json_typeof(payload)='object'
    and octet_length(payload::text)<=2097152),
  updated_at timestamptz not null default clock_timestamp(),
  primary key (owner_id,customer,channel,thread)
);
alter table public.luna_return_points enable row level security;
revoke all on public.luna_return_points from public,anon,authenticated;
grant select,insert(owner_id,customer,channel,thread,token,payload),
  update(token,payload) on public.luna_return_points to authenticated;
create policy own_return_points on public.luna_return_points for all to authenticated
  using ((select auth.uid())=owner_id) with check ((select auth.uid())=owner_id);

create function public.luna_return_point_clock() returns trigger
language plpgsql security invoker set search_path='' as $$
begin
  new.updated_at=clock_timestamp();
  return new;
end;
$$;
revoke all on function public.luna_return_point_clock() from public,anon,authenticated;
create trigger return_point_updated before update on public.luna_return_points
  for each row execute function public.luna_return_point_clock();
notify pgrst, 'reload schema';
