// Run with node and @electric-sql/pglite installed outside the production bundle.
// This test always creates an isolated in-memory database. It accepts no URL.
import {PGlite} from '@electric-sql/pglite';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';

const db = new PGlite();
const sql = name => readFile(new URL('../../supabase/'+name,import.meta.url),'utf8');
const one = '11111111-1111-4111-8111-111111111111';
const two = '22222222-2222-4222-8222-222222222222';
const scalar = async (q,params=[]) => Object.values((await db.query(q,params)).rows[0])[0];
try {
  await db.exec(`
    create role anon;
    create role authenticated;
    create role service_role bypassrls;
    create schema auth;
    create table auth.users(id uuid primary key);
    insert into auth.users values ('${one}'),('${two}');
    create function auth.uid() returns uuid language sql stable as $$ select current_setting('test.owner')::uuid $$;
    grant usage on schema auth to authenticated;
    create table standing_jobs(id text primary key, owner_id uuid, client text, rev bigint, enabled boolean default true, deleted_at bigint, kind text default 'weekly_digest', scope jsonb default '{}', last_period_key text, schedule text default 'daily', hour smallint default 0, minute smallint default 0, weekday smallint, last_run_at bigint, last_status text, updated_at bigint default 0);
    create table studies(owner_id uuid,tool text,deleted_at bigint,agreed jsonb);
    create table workspaces(id uuid,name text,owner_id uuid,client_name text,floor_order int,archived boolean default false,deleted_at bigint,line_type text);
    create table projects(owner_id uuid,walk_workspace_id text,deleted_at bigint);
    create table pace_ppm(workspace_id text,owner_id uuid,deleted_at bigint);
    create table snags(id uuid default gen_random_uuid(),workspace_id uuid,owner_id uuid,problem text,priority text,owner text,updated_at bigint,deleted_at bigint,archived_at bigint,status text default 'open');
    grant select on all tables in schema public to authenticated,service_role;
    grant update on standing_jobs to service_role;
    insert into standing_jobs(id,owner_id,client,rev) values ('run','${one}','Blue Bakery',1);
    insert into workspaces(id,owner_id,client_name,name) values
      ('${two}','${two}','Blue Bakery','Foreign tenant'), (gen_random_uuid(),'${one}','Orange','Other customer');
    insert into snags(workspace_id,owner_id,problem) values ('${two}','${two}','Private stoppage');
  `);
  const mail=await sql('migrations/20261125145243_luna_resend_deliveries.sql');
  await db.exec(mail.slice(mail.indexOf('create function public.luna_mail_line_briefing')));
  const migration=await sql('LUNA_BRIEFING_EDITIONS.sql');
  await db.exec(migration); await db.exec(migration);
  const period=await scalar("select to_char(now() at time zone 'Europe/London','YYYY-MM-DD')");
  const run=async (owner=one,rev=1,key=period)=>{
    await db.exec('set role service_role');
    try {return await scalar("select public.luna_prepare_briefing('run',$1,$2,$3)",[owner,rev,key]);}
    finally {await db.exec('reset role');}
  };
  const count=()=>scalar('select count(*)::int from luna_briefing_editions');
  assert.equal(await run(),false); // only other owner's lines
  await db.exec(`
    insert into workspaces(id,owner_id,client_name,name) values ('${one}','${one}','Blue Bakery','Oven');
    insert into snags(workspace_id,owner_id,problem) values ('${one}','${one}','Sealer stopped'), ('${one}','${two}','Other tenant');
    insert into studies values ('${one}','story',null,'{"story":{"client":"Blue  Bakery","archivedAt":123}}');
  `);
  assert.equal(await run(),false);
  await db.exec('update studies set deleted_at=1');
  assert.equal(await run(two),false);assert.equal(await run(one,2),false);
  assert.equal(await run(one,1,'2000-01-01'),false);
  await db.exec("update standing_jobs set scope='{\"problems\":false}'");
  assert.equal(await run(),false);
  await db.exec("update standing_jobs set scope='{}', enabled=false");
  assert.equal(await run(),false);
  await db.exec("update standing_jobs set enabled=true; revoke update on standing_jobs from service_role");
  await assert.rejects(run(),/permission denied/);
  assert.equal(await count(),0);
  await db.exec("grant update on standing_jobs to service_role");
  assert.equal(await run(),true);
  assert.equal(await run(),false);
  assert.equal(await count(),1);
  const saved=await scalar('select digest from luna_briefing_editions');
  assert.match(saved,/Active lines \(1\): Oven/);assert.match(saved,/Open problems: 1/);
  assert.match(saved,/Sealer stopped/);assert.doesNotMatch(saved,/Other|Foreign|Private/);
  await db.exec("update snags set status='closed'; update standing_jobs set last_period_key=null");
  assert.equal(await run(),false);
  assert.equal(await scalar('select digest from luna_briefing_editions'),saved);
  await db.exec(`set role authenticated;set test.owner='${one}'`);
  assert.equal(await count(),1);
  await assert.rejects(db.exec("update luna_briefing_editions set digest='changed'"),/permission denied/);
  await assert.rejects(scalar("select public.luna_prepare_briefing('run',auth.uid(),1,'x')"),/permission denied/);
  await db.exec(`set test.owner='${two}'`);assert.equal(await count(),0);
  await db.exec(`reset role; update studies set deleted_at=null;set role authenticated;set test.owner='${one}'`);
  assert.equal(await count(),0);
  await db.exec('reset role;set role anon');await assert.rejects(count(),/permission denied/);
  console.log('PASS offline bakehouse, retry, duplicate, correction, archive, owner and period boundaries');
} finally {await db.close();}
