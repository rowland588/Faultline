-- ============================================================================
-- MAIL CONTACTS (9 December 2026). Run ONCE. Safe to re-run.
--
-- People Rowland emails a report to: a name, an address, a role, an optional team.
-- They are NOT app users. This table does not invite anyone. Adding a row creates no account.
-- ============================================================================

create table if not exists public.mail_contacts (
  id          text primary key,
  owner_id    uuid not null default auth.uid(),
  name        text not null,
  email       text not null,
  role        text,
  team        text,
  created_at  bigint not null,
  updated_at  bigint not null,
  deleted_at  bigint
);

alter table public.mail_contacts add column if not exists rev bigint;

create sequence if not exists public.faultline_rev_seq;
create or replace function public.faultline_stamp_rev() returns trigger language plpgsql as $stamp$
begin new.rev := nextval('public.faultline_rev_seq'); return new; end $stamp$;

drop trigger if exists faultline_rev on public.mail_contacts;
create trigger faultline_rev before insert or update on public.mail_contacts
  for each row execute function public.faultline_stamp_rev();

update public.mail_contacts set rev = nextval('public.faultline_rev_seq') where rev is null;
create index if not exists idx_mail_contacts_rev on public.mail_contacts (rev);

alter table public.mail_contacts enable row level security;

drop policy if exists "mail contacts are the owner's" on public.mail_contacts;
create policy "mail contacts are the owner's" on public.mail_contacts
  for all to authenticated
  using (owner_id = (select auth.uid()))
  with check (owner_id = (select auth.uid()));

select 'mail_contacts', (select count(*) from information_schema.tables where table_schema = 'public' and table_name = 'mail_contacts');
