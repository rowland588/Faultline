-- Run ONCE. Safe to re-run. Private consulting evidence is independent of shared project media.
insert into storage.buckets (id,name,public,file_size_limit)
values ('consultant-evidence','consultant-evidence',false,52428800)
on conflict (id) do nothing;

do $pol$
begin
  if not exists (select 1 from storage.buckets where id='consultant-evidence' and public=false) then
    raise exception 'Expected a private consultant-evidence bucket';
  end if;
  if not exists (select 1 from pg_policies where schemaname='storage' and tablename='objects' and policyname='consultant evidence upload') then
    create policy "consultant evidence upload" on storage.objects for insert to authenticated
      with check (bucket_id='consultant-evidence' and (storage.foldername(name))[1]=(select auth.uid())::text
        and name ~ '^[0-9a-f-]{36}/[0-9a-f-]{36}$');
  end if;
  if not exists (select 1 from pg_policies where schemaname='storage' and tablename='objects' and policyname='consultant evidence read') then
    create policy "consultant evidence read" on storage.objects for select to authenticated
      using (bucket_id='consultant-evidence' and (storage.foldername(name))[1]=(select auth.uid())::text
        and owner_id=(select auth.uid())::text);
  end if;
end $pol$;
select policyname,cmd,roles,qual,with_check, (select public from storage.buckets where id='consultant-evidence') as public_bucket
from pg_policies where schemaname='storage' and tablename='objects' and policyname like 'consultant evidence %';
