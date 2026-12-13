-- Luna's chat provider, one row. The assist function reads it with the service role.
-- Signed-in clients have no policy, so they cannot read or write it. The owner switches
-- it from Settings after a confirm. When this table is absent, LUNA_PROVIDER (default openai) is used.
-- Apply by hand. This file is not run by the app.

create table if not exists public.luna_provider (
  id int primary key default 1 check (id = 1),
  provider text not null default 'openai' check (provider in ('grok', 'claude', 'openai')),
  updated_at timestamptz not null default now()
);

alter table public.luna_provider enable row level security;

-- No policies on purpose. The service role bypasses row security. A signed-in person does not.

revoke all on table public.luna_provider from public, anon, authenticated;
grant select, insert, update on table public.luna_provider to service_role;
insert into public.luna_provider(id, provider) values (1, 'openai') on conflict (id) do nothing;

select to_regclass('public.luna_provider') as luna_provider;
