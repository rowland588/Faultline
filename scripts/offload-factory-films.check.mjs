import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, writeFile, readdir, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { createHash } from 'node:crypto';
import { offloadFilms, MEDIA_ORIGIN } from './offload-factory-films.mjs';
const digest = body => createHash('sha256').update(body).digest('hex');
async function fixture(t) {
  const directory = await mkdtemp(join(tmpdir(), 'film-offload-'));
  t.after(() => rm(directory, { recursive: true, force: true }));
  const files = {'e01.mp4':Buffer.from('first film'), 's02.mp4':Buffer.from('second film')};
  for (const [name, data] of Object.entries(files)) await writeFile(join(directory,name),data);
  await writeFile(join(directory,'keep.txt'),'unrelated');
  const remote = new Map();
  let downloads = 0;
  const deps = {directory,
    listObjects: async () => ({blobs:[...remote.values()],hasMore:false}),
    putObject: async (pathname, data, options) => {
      assert.equal(options.access,'public'); assert.equal(options.allowOverwrite,false); assert(!remote.has(pathname));
      const body=Buffer.from(data); const item={pathname,url:`${MEDIA_ORIGIN}/${pathname}`,size:body.length,etag:digest(body),body,contentType:options.contentType};remote.set(pathname,item);return item;
    },
    fetchObject: async url => {downloads++; const item=remote.get(new URL(url).pathname.slice(1));return new Response(item.body,{headers:{'content-type':item.contentType}});},
  };
  return {files,remote,deps,directory,downloads:()=>downloads};
}
test('uploads and verifies all films before dropping only output MP4s; reuses byte proofs on subsequent builds', async t => {
  const f=await fixture(t);const result=await offloadFilms(f.deps);assert.equal(result.count,2);assert.equal(result.bytes,21);assert.deepEqual(await readdir(f.directory),['keep.txt']);assert.equal(f.downloads(),2);
  for(const [name,data] of Object.entries(f.files)) await writeFile(join(f.directory,name),data);
  const again=await offloadFilms(f.deps);assert.equal(again.added,0);assert.equal(f.downloads(),2);assert.deepEqual(await readdir(f.directory),['keep.txt']);
});
test('keeps every deployment file when verification fails',async t=>{const f=await fixture(t);await assert.rejects(offloadFilms({...f.deps,fetchObject:async()=>new Response('wrong bytes',{headers:{'content-type':'video/mp4'}})}),/byte verification/);assert.deepEqual((await readdir(f.directory)).sort(),['e01.mp4','keep.txt','s02.mp4']);});
test('budget failure makes no uploads and retains all output',async t=>{const f=await fixture(t);await assert.rejects(offloadFilms({...f.deps,limit:10}),/budget/);assert.equal(f.remote.size,0);assert.equal((await readdir(f.directory)).length,3)});
test('an existing immutable ID with different size cannot overwrite the remote', async t=>{const f=await fixture(t);await f.deps.putObject('factory-science/e01.mp4','different',{access:'public',allowOverwrite:false,contentType:'video/mp4'});await assert.rejects(offloadFilms(f.deps),/immutable ID/);assert.equal((await readdir(f.directory)).length,3)});
