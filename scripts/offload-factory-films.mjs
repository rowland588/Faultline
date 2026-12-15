/* Public training films only. Never copy customer evidence, uploads or other files.
 * The stable same-origin playback route is kept by vercel.json. Local builds keep
 * their files; hosted builds omit them only after all copies have been verified. */
import { createHash } from 'node:crypto';
import { readdir, readFile, unlink } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { list, put } from '@vercel/blob';

export const MEDIA_ORIGIN = 'https://d0gxaupnp5ot8ep3.public.blob.vercel-storage.com';
const PREFIX = 'factory-science/';
const MAX_STORE_BYTES = 750_000_000; // reserve at least 250 MB of the nominal 1 GB allowance
const sha = value => createHash('sha256').update(value).digest('hex');
const urlFor = pathname => `${MEDIA_ORIGIN}/${pathname}`;
const sameUrl = (actual, pathname) => new URL(actual).href === new URL(urlFor(pathname)).href;

async function allObjects(listObjects) {
  const objects = new Map();
  let cursor;
  do {
    const page = await listObjects({ limit: 1000, ...(cursor ? { cursor } : {}) });
    for (const blob of page.blobs) objects.set(blob.pathname, blob);
    if (page.hasMore && (!page.cursor || page.cursor === cursor)) throw new Error('Film storage listing did not advance');
    cursor = page.hasMore ? page.cursor : undefined;
  } while (cursor);
  return objects;
}

export async function offloadFilms({ directory, listObjects = list, putObject = put, fetchObject = fetch, limit = MAX_STORE_BYTES } = {}) {
  const files = (await readdir(directory, { withFileTypes: true })).filter(e => e.isFile() && /^[a-z0-9][a-z0-9-]*\.mp4$/i.test(e.name));
  if (!files.length) throw new Error('No Factory Science films found in the build output');
  // Refuse to silently exclude nonstandard film names from the migration.
  const mp4s = (await readdir(directory)).filter(name => /\.mp4$/i.test(name));
  if (mp4s.length !== files.length) throw new Error('Unsupported film filename in build output');
  const objects = await allObjects(listObjects);
  const films = [];
  let added = 0;
  for (const entry of files) {
    const file = join(directory, entry.name);
    const body = await readFile(file);
    const pathname = PREFIX + entry.name;
    const existing = objects.get(pathname);
    if (existing && (existing.size !== body.length || !sameUrl(existing.url, pathname))) throw new Error(`Existing film differs from its immutable ID: ${entry.name}`);
    if (!existing) added += body.length;
    films.push({ file, pathname, size: body.length, checksum: sha(body), existing });
  }
  const oldBytes = [...objects.values()].reduce((sum, item) => sum + item.size, 0);
  if (oldBytes + added + films.length * 512 > limit) throw new Error('Public training media exceeds the reserved storage budget; current live deployment is unchanged');
  async function verifyFilm(film) {
    let blob = film.existing;
    if (!blob) {
      blob = await putObject(film.pathname, await readFile(film.file), { access: 'public', addRandomSuffix: false, allowOverwrite: false, contentType: 'video/mp4', multipart: film.size > 8_000_000 });
    }
    if (!sameUrl(blob.url, film.pathname) || !blob.etag) throw new Error(`Unexpected storage destination for ${film.pathname}`);
    // Bind proof to the remote object's ETag as well as local bytes. A subsequent
    // build reuses the proof only for the same object and same content.
    const proof = `verified-films/${film.checksum}-${sha(blob.etag)}.json`;
    if (!objects.has(proof)) {
      const response = await fetchObject(blob.url, { cache: 'no-store', redirect: 'error' });
      if (!response.ok || !response.headers.get('content-type')?.toLowerCase().startsWith('video/mp4')) throw new Error(`Film playback check failed for ${film.pathname}`);
      if (sha(Buffer.from(await response.arrayBuffer())) !== film.checksum) throw new Error(`Film byte verification failed for ${film.pathname}`);
      await putObject(proof, JSON.stringify({ sha256: film.checksum, bytes: film.size }), { access: 'public', addRandomSuffix: false, allowOverwrite: false, contentType: 'application/json' });
      objects.set(proof, { size: 0 });
    }
  }
  // Limit parallel transfers to four to keep memory, bandwidth and API usage bounded.
  for (let i = 0; i < films.length; i += 4) {
    const outcomes = await Promise.allSettled(films.slice(i, i + 4).map(verifyFilm));
    const failure = outcomes.find(outcome => outcome.status === "rejected");
    if (failure) throw failure.reason;
  }
  // No source files are removed. A failed transfer never reaches this step.
  for (const film of films) await unlink(film.file);
  return { count: films.length, bytes: films.reduce((sum, film) => sum + film.size, 0), added };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  if (process.env.VERCEL !== '1') console.log('Factory Science: local build, films retained.');
  else {
    try {
      if (!process.env.BLOB_READ_WRITE_TOKEN) throw new Error('Missing media storage token');
      const result = await offloadFilms({ directory: resolve('dist/factory-science') });
      console.log(`Factory Science: verified ${result.count} films, ${result.bytes} bytes removed from deployment output; ${result.added} newly uploaded.`);
    } catch { // never write storage credentials or request diagnostics to CI logs
      console.error('Factory Science: storage migration failed; build stopped before publication. Check the media store connection, capacity and immutable film IDs.');
      process.exitCode = 1;
    }
  }
}
