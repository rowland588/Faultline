import { withActionSources, ACTION_SOURCE_TAG, actionSourcesOfJSON, actionSourcesToJSON, sourceKey, type ActionSource } from '../lib/actionSources';
/* The offline-first sync engine. IndexedDB stays the source of truth; this
 * mirrors it to Supabase last-write-wins by each row's clock, uploads/downloads
 * media blobs, and propagates deletes via tombstones. Inert unless configured
 * AND signed in — the app is fully usable with neither.
 *
 * Three design rules, each earned the hard way:
 *
 * 1. SYNC IS NEVER SOMETHING THE USER DOES. Every local write requests a push
 *    (debounced a moment to batch bursts), and a realtime subscription tells
 *    every other signed-in device to pull the instant the cloud changes. The
 *    interval/focus/online kicks below are fallbacks, not the mechanism.
 *
 * 2. THE PULL CURSOR IS SERVER-ASSIGNED, NEVER A DEVICE CLOCK. Each cloud row
 *    carries `rev`, stamped from one global sequence by a DB trigger (see
 *    supabase/SYNC_UPGRADE.sql). Pulling "rev > last seen" cannot lose data.
 *    The previous design compared THIS device's clock against rows stamped by
 *    OTHER devices' clocks — any skew made a device silently skip rows forever,
 *    which is exactly the "my phone and laptop don't match" failure.
 *    (updated_at remains the LWW conflict clock; rev is transport only.)
 *
 * 3. A FAILED MEDIA TRANSFER IS RETRIED UNTIL IT SUCCEEDS. Failures land in
 *    persistent retry queues drained on every sync. Before, one network blip
 *    left a clip as "not on this device yet" forever, because retry only
 *    happened if its ROW changed again — which it never did. */
import { adoptLocalBusiness } from '../org/orgData';
import { inPane } from '../lib/pane';
import { supabase, cloudConfigured } from './client';
import { MAPS, SYNC_KINDS, type MediaKey } from './mappers';
import { withUsableMime } from '../lib/mime';
import { CLOUD_FILE_LIMIT } from '../lib/transcode';
import { goneKeys } from '../tools/video/footage';
import { stampWalkFacts } from '../lib/walk';
import { oneRecordPerMachine } from '../db/machineMerge';
import type { StudyFacts } from '../lib/study';
import type { SyncKind } from '../db';
import {
  rawAll, rawGet, rawPutIf, hasBlob, getBlob, putBlob, deleteBlobs, applyRemoteDelete,
  listTombstones, clearTombstones, getSyncCursor, setSyncCursor, getDB, onLocalWrite,
} from '../db';

const BUCKET = 'media';
const CHUNK = 200;
const PAGE = 500;

export type SyncState = 'idle' | 'syncing' | 'error' | 'signedout';
export interface SyncStatus {
  state: SyncState;
  lastSyncedAt: number | null;
  error?: string;
  /** The cloud DB predates the rev upgrade — sync works (legacy mode) but the
   *  one-time supabase/SYNC_UPGRADE.sql should be run. */
  schemaOutdated?: boolean;
  /** Files still waiting to go up, and still waiting to come down. "Is
   *  everything synced?" has to be answerable with a number, not a feeling —
   *  a cloud icon that always looks the same cannot tell you when a walk you
   *  filmed an hour ago is still sitting on this phone. */
  pendingUp?: number;
  pendingDown?: number;
  /** Named by a record and not in the cloud at all: the device that took it
   *  has not sent it. No amount of waiting on THIS device brings it down, so
   *  it is counted apart from what is merely still on its way. */
  missingDown?: number;
  /** Of those, how many are films — the rest are photos. */
  missingFilms?: number;
  /** Missing files somebody has said to stop waiting for. Still fetched the
   *  moment they reach the cloud; no longer counted. */
  quietMissing?: number;
  /** ROWS THE CLOUD REFUSED on the last pass, by kind — a policy that said no,
   *  a column the cloud has not got, a bad legacy row. They stay on this
   *  device and go again next pass. Counted and named because for nine days
   *  every workspace write was refused and nothing on screen said so
   *  (docs/REVIEW.md, item 2): silence has to mean accepted, not unknown. */
  refused?: { kind: string; rows: number; message: string }[];
  /** EDITS OF OURS A NEWER COPY REPLACED. Last-write-wins is the right rule
   *  for a team this size, but the loser used to lose in silence. Kept in
   *  meta until somebody says they have seen them (docs/REVIEW.md, 5). */
  overwritten?: Overwritten[];
  /** CHANGES ON THIS DEVICE THE CLOUD HAS NOT GOT — rows and deletes. Files
   *  are pendingUp; this is everything else. Counted on every pass, and when a
   *  pass could not reach the cloud at all, so "backed up" is never said while
   *  a morning's typing sits on a phone with no signal. */
  unsent?: number;
  /** FILES THE CLOUD REFUSED AS TOO BIG (over the bucket's limit). Kept on this
   *  device, not sent again every pass, and said — the laptop cannot get
   *  them however long it waits. */
  tooBig?: { key: string; bytes: number }[];
}
export interface Overwritten { kind: string; id: string; title: string; at: number }
const OVERWRITTEN_KEY = 'overwritten';
async function readOverwritten(): Promise<Overwritten[]> {
  const m = (await metaGet(OVERWRITTEN_KEY)) as { rows?: Overwritten[] } | undefined;
  return m?.rows ?? [];
}
/** The title a person would know the row by, whatever kind it is. */
export function titleOf(row: Record<string, unknown>): string {
  for (const k of ['what', 'title', 'name', 'problem', 'text', 'product', 'note']) {
    const v = row[k]; if (typeof v === 'string' && v.trim()) return v.trim().slice(0, 80);
  }
  return 'an item';
}
/** They have been seen: forget them. */
export async function clearOverwritten(): Promise<void> {
  await metaPut(OVERWRITTEN_KEY, { rows: [] });
  set({ overwritten: [] });
}
let status: SyncStatus = { state: 'signedout', lastSyncedAt: null };
const listeners = new Set<() => void>();
export const onSyncChange = (fn: () => void): (() => void) => { listeners.add(fn); return () => { listeners.delete(fn); }; };
export const syncStatus = (): SyncStatus => status;
function set(s: Partial<SyncStatus>) { status = { ...status, ...s }; listeners.forEach(f => { try { f(); } catch { /* ignore */ } }); }
// A dev-only seam so the account row can be driven in a browser with a status
// the sandbox cannot reach for real (a refused push). Not in the built app.
if (import.meta.env.DEV && typeof window !== 'undefined') (window as unknown as { __faultlineSyncSet?: typeof set }).__faultlineSyncSet = set;

/** Who is signed in on THIS device — read from the session it holds, not
 *  asked of the server.
 *
 *  It asked the server (auth.getUser), and with no signal the answer was
 *  "nobody": the pass stopped as 'signedout', the account menu went on saying
 *  "Everything on this device is backed up", and Sign out — which checks for
 *  an error before it wipes the device — found none and wiped a phone holding
 *  a clip filmed with no signal (scripts/sync-two-devices.mjs, scenario 3).
 *  The server still checks every request it is sent; this only decides
 *  whether there is anybody to sync for. */
async function sessionUser(): Promise<{ id: string; email: string } | null> {
  if (!supabase) return null;
  const { data } = await supabase.auth.getSession();
  const u = data.session?.user;
  return u ? { id: u.id, email: u.email ?? '' } : null;
}

/** A request that never reached the server — no signal, a dropped connection —
 *  as opposed to the server answering no. supabase-js reports both as an
 *  error; only the second is the cloud refusing anything. */
export const isNoConnection = (e: unknown): boolean => {
  const x = e as { code?: string; status?: number; message?: string } | null;
  if (!x) return false;
  if (x.code && x.code !== '' && !/^\d{3}$/.test(x.code)) return false;
  return /failed to fetch|networkerror|network request failed|load failed|fetch failed|err_internet|err_connection|the network connection was lost/i.test(x.message ?? '');
};
class NoConnection extends Error {}

/** Storage saying the file is bigger than the bucket will ever take. Sent
 *  again it is refused again, every pass, for ever. */
export const isTooLarge = (e: unknown): boolean => {
  const x = e as { status?: number; statusCode?: string; message?: string } | null;
  return !!x && (x.status === 413 || x.statusCode === '413' || /exceeded the maximum allowed size|payload too large/i.test(x.message ?? ''));
};
/** The bucket's limit as it stands (Supabase's global 50 MB; the `media`
 *  bucket sets none of its own) — kept beside the code that makes a film fit
 *  it (lib/transcode fitVideo). Used only to WARN at the moment a file is
 *  added — the upload still goes, and the server's 413 is what decides. */
export { CLOUD_FILE_LIMIT };

/** The sizes of any of these files that are over the cloud's limit — for
 *  saying so the moment one is added, rather than letting the sync find out
 *  later and in silence. */
export async function overCloudLimit(keys: string[]): Promise<number[]> {
  const out: number[] = [];
  for (const k of keys) { const b = await getBlob(k); if (b && b.size > CLOUD_FILE_LIMIT) out.push(b.size); }
  return out;
}

/* ---------- meta helpers ---------- */
async function metaGet(key: string) { return (await getDB()).get('meta', key); }
async function metaPut(key: string, value: unknown) { await (await getDB()).put('meta', value as never, key); }
async function keySet(metaKey: string): Promise<Set<string>> {
  const m = (await metaGet(metaKey)) as { keys: string[] } | undefined;
  return new Set(m?.keys ?? []);
}
async function keySetPut(metaKey: string, keys: Set<string>) { await metaPut(metaKey, { keys: [...keys] }); }

/* ---------- rev cursors (server-assigned, per table) ---------- */
const REV_KEY = 'revCursor';
async function revCursors(): Promise<Record<string, number>> {
  return ((await metaGet(REV_KEY)) as Record<string, number> | undefined) ?? {};
}
/** CAS-advance one table's rev cursor: only writes if it still holds the value
 *  this sync started from, so a Full re-sync's reset can't be clobbered by an
 *  in-flight pass completing after it. */
async function advanceRev(kind: SyncKind, from: number, to: number): Promise<void> {
  const cur = await revCursors();
  if ((cur[kind] ?? 0) === from) { cur[kind] = to; await metaPut(REV_KEY, cur); }
}

/** Which kinds have no rev column yet — PER KIND, not one flag for the cloud.
 *
 *  It was one flag, and that made a single un-migrated table everyone's problem:
 *  a new table whose SQL added no rev answered the pull with 42703, which was
 *  read as "this whole cloud is too old for rev cursors", and every OTHER
 *  table — snags, the tracker, the lever tree — silently dropped to the
 *  device-clock cursor for the rest of the session. That cursor can skip rows
 *  when two phones disagree about the time, so one missing column quietly
 *  degraded the sync of everything that was already working.
 *
 *  A kind lands in here on its first 42703 and stays for the session: the
 *  fallback is the same, its blast radius is one table. */
const noRev = new Set<SyncKind>();
const isMissingRev = (e: { code?: string; message?: string }) =>
  e.code === '42703' || /column .*\brev\b|(?:\brev\b).* does not exist/i.test(e.message ?? '');

/** A table this build knows about that the cloud doesn't have yet (its one-time
 *  SQL hasn't been run). Sync must keep working for everything else — the new
 *  kind just waits; nothing is lost because its cursor never advances. */
const isMissingTable = (e: { code?: string; message?: string }) =>
  e.code === '42P01' || /relation .* does not exist|could not find the table/i.test(e.message ?? '');

/* Contacts sync once MAIL_CONTACTS.sql is applied. Until then the table is missing on purpose:
 * skip the kind, and do not tell the person the whole backup is behind SYNC_UPGRADE.sql. */
const QUIET_UNTIL_SQL = new Set<SyncKind>(['mail_contacts']);
const missingQuietly = (kind: SyncKind, error: { code?: string; message?: string }) =>
  QUIET_UNTIL_SQL.has(kind) && isMissingTable(error);

/** A COLUMN this build writes that the cloud doesn't have yet — the same
 *  situation as a missing table, one migration smaller. Without this a single
 *  un-migrated column threw and aborted the whole sync pass, so every other
 *  kind stopped syncing too until the SQL was run. Treated the same way: this
 *  kind holds its cursor and retries, everything else carries on. */
const isMissingColumn = (e: { code?: string; message?: string }) =>
  e.code === '42703' || /column .* does not exist|could not find the .* column/i.test(e.message ?? '');

/* ---------- media ----------
 * SHARED workspaces need a shared namespace: new uploads go to the flat
 * `${key}` path (keys are uuids — no collisions), readable by the whole team.
 * Downloads try flat first, then the capturer's legacy per-user folder, then
 * our own — media uploaded before workspaces became shared lives under
 * `${uploaderUid}/${key}` and must keep working without re-uploading. */
/* A FILE THAT CAME DOWN DURING THIS PASS IS ALREADY UP TOO. `uploaded` takes
   what came down (FROM_CLOUD_KEY) once, at the start of a pass; the drain runs
   beside the pass, so a file landing after that — a clip's small poster comes
   down in a moment — was found on the device by the same pass when it pushed
   the row that names it, and sent straight back up from the laptop that had
   only downloaded it (sync-two-devices, scenario 4: the laptop back online,
   its merged test naming the phone's new clip; "thumb-…×2", 9 November). So
   every file fetched this session is known here, at once, and never sent. */
const cameDown = new Set<string>();
/** Whether this device fetched the file from the cloud this session — exported for its test. */
export const fetchedFromCloud = (key: string): boolean => cameDown.has(key);

// An object may be referenced by several rows and also be in the retry queue.
// Keep pendingUploads authoritative. Only pace repeated storage refusals in this session.
const refusedMedia = new Map<string, { next: number; delay: number }>();
async function uploadMedia(uid: string, attempted: Set<string>, keys: MediaKey[], uploaded: Set<string>, wanted: Set<string>, tooBig: Map<string, number>): Promise<void> {
  const sb = supabase!;
  for (const { key, mime } of keys) {
    if (!key) continue;
    if (uploaded.has(key) || tooBig.has(key)) continue;
    if (cameDown.has(key)) { uploaded.add(key); continue; }
    wanted.add(key);
    const object = JSON.stringify([uid, key]);
    const refusal = refusedMedia.get(object);
    if (attempted.has(key) || (refusal && Date.now() < refusal.next)) continue;
    attempted.add(key);
    const raw = await getBlob(key);
    if (raw && cameDown.has(key)) { uploaded.add(key); wanted.delete(key); continue; }   // landed while we looked
    if (!raw) { uploaded.add(key); continue; }         // referenced but gone locally — skip
    // Send a real content type. Storage echoes this back on download, so an
    // octet-stream here is what makes the clip unplayable on every OTHER device.
    const blob = await withUsableMime(raw, mime);
    /* Known too big before a byte is sent: not worth fifty-odd megabytes of a
       phone's data to be told so again. */
    if (blob.size > CLOUD_FILE_LIMIT) { tooBig.set(key, blob.size); wanted.delete(key); continue; }
    const { error } = await sb.storage.from(BUCKET).upload(key, blob, { upsert: true, contentType: blob.type || 'application/octet-stream' });
    if (error) {
      /* TOO BIG FOR THE CLOUD is not "still to back up". It was counted as
         that, and sent again — tens of megabytes of somebody's mobile data —
         on every pass for ever, while the laptop waited for a film that could
         never arrive and nothing on either screen said why. Now it is set
         aside, by name and size, kept on this device, and said. Repair sync
         tries it again (the limit is a setting that can be raised). */
      if (isTooLarge(error)) { tooBig.set(key, blob.size); wanted.delete(key); }
      else if (Number((error as {status?: number}).status) === 400 || Number((error as {statusCode?: string}).statusCode) === 400) {
        const delay = Math.min(300000, (refusal?.delay ?? 30000) * 2);
        refusedMedia.set(object, { next: Date.now() + delay, delay });
      }
      continue;                                        // otherwise stays in `wanted` − `uploaded` → retried next sync
    }
    refusedMedia.delete(object);
    uploaded.add(key);
  }
}
/** A storage answer that means "no such file", as opposed to a dropped
 *  connection. The API answers a missing object with a 400 whose body says
 *  404; a network failure never gets that far. */
export const isNotThere = (e: unknown): boolean => {
  const x = e as { status?: number; statusCode?: string; message?: string } | null;
  return !!x && (x.status === 404 || x.statusCode === '404' || /not.?found/i.test(x.message ?? ''));
};

/** Fetch one file into this device. 'absent' only when every place it could
 *  be says it is not there; anything else that failed is worth another go. */
async function downloadOne(uid: string, key: string, owner?: string, mime?: string): Promise<'got' | 'absent' | 'failed'> {
  const sb = supabase;
  if (!sb) return 'failed';
  const paths = [key, ...(owner && owner !== uid ? [`${owner}/${key}`] : []), `${uid}/${key}`];
  let absentEverywhere = true;
  for (const path of paths) {
    const { data, error } = await sb.storage.from(BUCKET).download(path);
    if (!error && data) {
      // Re-derive the type from the bytes: what comes back off the wire is often
      // application/octet-stream, which no <video> or <img> will render.
      const typed = await withUsableMime(data, mime);
      cameDown.add(key);   // before the bytes are local: a pass's upload must never see them first (below)
      await putBlob(key, typed);
      return 'got';
    }
    if (!isNotThere(error)) absentEverywhere = false;
  }
  return absentEverywhere ? 'absent' : 'failed';
}

/* ---------- THE DOWNLOAD QUEUE ----------
 *
 * Rowland, on the laptop: "20 still coming down … I need instant connecting
 * sync between devices, not this uploading system."
 *
 * The records WERE instant — a test typed on the phone is on the laptop a
 * second or two later. What was not was everything behind them, for three
 * reasons, and the counter could not tell them apart:
 *
 * 1. THE PULL WAITED FOR THE FILMS. Every row the pull took from the cloud
 *    fetched its media there and then, before the next row. A walk is tens of
 *    megabytes: a laptop's first pull sat on each video in turn, and every row
 *    after it — and every change made on the phone in the meantime — waited
 *    behind the film. The push was cured of this a long time ago ("rows before
 *    blobs"); the pull never was. Now the pull only QUEUES a file, and the
 *    queue drains on its own, beside the sync rather than inside it: photos
 *    first, films last, one at a time, counting down as each lands.
 *
 * 2. SOME OF THEM WERE NEVER COMING. Eight files named by records in the
 *    cloud were not in the cloud: walk films from August and September that
 *    never left the phone that shot them. "It carries on by itself" was not
 *    true of those — no amount of waiting on the laptop fetches a file that
 *    is only on a phone. They are counted apart now, and the words say where
 *    they are.
 *
 * 3. THE QUEUE NEVER FORGOT. A file whose record had since been deleted
 *    stayed in the queue for ever. It is pruned to what a live record names.
 */
const DOWN_KEY = 'pendingDownloads';
type DownEntry = { owner?: string; mime?: string };
let queueLock: Promise<unknown> = Promise.resolve();
/** Read-modify-write of the queue, one at a time — the sync pass and the
 *  drain both change it, and two overlapping writes would lose one. */
function withQueue<T>(fn: (q: Map<string, DownEntry>) => Promise<T> | T): Promise<T> {
  const run = queueLock.then(async () => {
    await loadQuiet();
    const q = new Map<string, DownEntry>();
    for (const s of await keySet(DOWN_KEY)) {
      const i = s.indexOf('|');
      q.set(i < 0 ? s : s.slice(0, i), { owner: i < 0 ? undefined : s.slice(i + 1) || undefined, mime: mimes.get(i < 0 ? s : s.slice(0, i)) });
    }
    const out = await fn(q);
    await keySetPut(DOWN_KEY, new Set([...q].map(([k, e]) => (e.owner ? `${k}|${e.owner}` : k))));
    return out;
  });
  queueLock = run.catch(() => undefined);
  return run;
}
/** The type each queued file was named with, for this session — the queue on
 *  disk keeps only key and owner, and the bytes say the rest. */
const mimes = new Map<string, string>();
/** Files known not to be in the cloud, this session. Still queued — the phone
 *  that has one may send it at any moment — but not counted as "coming". */
const absent = new Set<string>();

const isFilm = (key: string) => (mimes.get(key) ?? '').startsWith('video/');

/* STOP WAITING FOR THESE. Rowland: "it says seven things only available on
   the phone, I click repair sync, nothing happens." Nothing could: a file that
   never left the phone that took it is not in the cloud for any repair to
   fetch. Said once, it can be set aside — kept in the queue, so it still comes
   down the moment that phone sends it, but no longer counted on every screen. */
const QUIET_KEY = 'quietMissing';
const quiet = new Set<string>();
let quietLoad: Promise<void> | null = null;
const loadQuiet = (): Promise<void> =>
  (quietLoad ??= Promise.all([
    keySet(QUIET_KEY).then(ks => { for (const k of ks) quiet.add(k); }),
    /* when each missing file was first found missing, kept across sessions
       ("key@ms") — so a file missing for days is not given the ten minutes of
       fast retries again every time the app opens (askLater, below) */
    keySet(ABSENT_KEY).then(ks => {
      for (const s of ks) {
        const i = s.lastIndexOf('@'), at = Number(s.slice(i + 1));
        if (i > 0 && Number.isFinite(at) && !absentSince.has(s.slice(0, i))) absentSince.set(s.slice(0, i), at);
      }
    }),
  ]).then(() => undefined));
const ABSENT_KEY = 'absentSince';
const saveAbsentSince = () => keySetPut(ABSENT_KEY, new Set([...absentSince].map(([k, at]) => `${k}@${at}`)));

function countDown(q: Map<string, DownEntry>) {
  const gone = [...q.keys()].filter(k => absent.has(k));
  const missing = gone.filter(k => !quiet.has(k));
  set({
    pendingDown: q.size - gone.length,
    missingDown: missing.length,
    missingFilms: missing.filter(isFilm).length,
    quietMissing: gone.length - missing.length,
  });
}

/** Set aside every file that is only on the phone that took it. */
export async function stopWaitingForMissing(): Promise<void> {
  await loadQuiet();
  await withQueue(async q => {
    for (const k of q.keys()) if (absent.has(k)) quiet.add(k);
    for (const k of [...quiet]) if (!q.has(k)) quiet.delete(k);
    await keySetPut(QUIET_KEY, quiet);
    countDown(q);
  });
}

/* A FILE THAT CAME DOWN IS ALREADY UP. The laptop fetched the phone's film,
   and the next time it pushed the test that names it — a typo fixed, a box
   ticked — it sent the whole film back up, because `uploaded` only ever
   learnt about files this device had sent. Every edit on a second device
   cost the full size of everything it had downloaded, once each; a 40 MB
   film over a site's 4G. Remembered here as it lands, and folded into
   `uploaded` at the start of the next pass. */
const FROM_CLOUD_KEY = 'fromCloud';
let fromCloudLock: Promise<unknown> = Promise.resolve();
function withFromCloud<T>(fn: (keys: Set<string>) => T): Promise<T> {
  const run = fromCloudLock.then(async () => {
    const keys = await keySet(FROM_CLOUD_KEY);
    const out = fn(keys);
    await keySetPut(FROM_CLOUD_KEY, keys);
    return out;
  });
  fromCloudLock = run.catch(() => undefined);
  return run;
}
const noteFromCloud = (key: string) => withFromCloud(keys => { keys.add(key); });

let draining = false;
let drainAgain = false;
/* NOT THERE YET IS NOT GONE. Rowland, 7 October: "took snags on the phone,
   video and pictures; on the laptop it says 'will download on next sync' —
   we want as close to immediate as possible." The phone sends the record
   first and its files after it ("rows before blobs"), so the laptop, woken by
   the record, asked for the files seconds before they were up, was told "not
   there", and did not ask again until its next pass — and a file landing
   changes no record, so nothing woke it.

   A file that has just been found not there yet is asked for again at once
   and often — 2, 2, 3, 3, 5, 5, 8, 10 seconds, then every 15 — for ten
   minutes, the time a film takes to leave a phone on poor signal. After that
   it is one of the files that never left the phone that took it (counted
   apart, below), and the ordinary passes ask for it, not this. */
const RETRY_SECONDS = [2, 2, 3, 3, 5, 5, 8, 10, 15];
const FRESH_MS = 10 * 60_000;
/** When each file was first found not there, this session. */
const absentSince = new Map<string, number>();
let retryAt = 0, retryTimer: ReturnType<typeof setTimeout> | undefined, lastUid: string | undefined;
const freshAbsent = () => [...absent].filter(k => Date.now() - (absentSince.get(k) ?? 0) < FRESH_MS);
/** A file first found missing this recently is asked for every few seconds:
 *  its record is here and its bytes are still leaving the phone that took it
 *  (Rowland, 7 October: "as close to immediate as possible"). The back-off
 *  is for the ones that have been missing a while. */
const STEADY_MS = 2 * 60_000, STEADY_SECONDS = 3;
function retryAbsentSoon(uid: string, gotAny: boolean) {
  if (retryTimer) clearTimeout(retryTimer);
  retryTimer = undefined;
  if (gotAny) retryAt = 0;
  const fresh = freshAbsent();
  if (!fresh.length || typeof window === 'undefined') { retryAt = 0; return; }
  const youngest = Math.min(...fresh.map(k => Date.now() - (absentSince.get(k) ?? 0)));
  const wait = youngest < STEADY_MS ? STEADY_SECONDS : RETRY_SECONDS[Math.min(retryAt, RETRY_SECONDS.length - 1)];
  if (youngest >= STEADY_MS) retryAt++;
  retryTimer = setTimeout(() => { retryTimer = undefined; void retryFresh(uid); }, wait * 1000);
}
/** Ask again for only the files just found not there — never the whole queue. */
async function retryFresh(uid: string): Promise<void> {
  let gotAny = false;
  for (const key of freshAbsent()) {
    const e = await withQueue(q => q.get(key));
    if (!e) { absent.delete(key); continue; }           // its record went
    if ((await getFile(uid, key, e)) === 'got') gotAny = true;
  }
  retryAbsentSoon(uid, gotAny);
}
/** One file, with the queue and the counts kept true either way. */
async function getFile(uid: string, key: string, e?: DownEntry, wait = SLOW_MS): Promise<'got' | 'absent' | 'failed'> {
  const r = await downloadShared(uid, key, e?.owner, e?.mime ?? mimes.get(key), wait);
  if (r === 'got') {
    absent.delete(key);
    if (absentSince.delete(key)) await saveAbsentSince();
    await noteFromCloud(key);
  } else if (r === 'absent') {
    absent.add(key);
    if (!absentSince.has(key)) { absentSince.set(key, Date.now()); await saveAbsentSince(); }
  }
  await withQueue(q => { if (r === 'got') q.delete(key); countDown(q); });
  return r;
}

/* One fetch per file at a time — the screen asking for it and the queue
   reaching it share the one download, so a film never comes down twice. */
const fetching = new Map<string, Promise<'got' | 'absent' | 'failed'>>();
/* A FILE LONG MISSING IS ASKED FOR NOW AND THEN, NOT ON EVERY PASS.
   Walkthrough, 25 October: five photos that never left the phone that took
   them were asked for about 200 times a day each, from every browser, each
   ask up to three storage paths — every pass and every screen showing them
   asked again, and every answer was "not there". Past its first ten minutes
   (FRESH_MS, the fast retries above) a missing file is asked for at most once
   every SLOW_MS in the background, and AT ONCE whenever someone is likely to be
   waiting for it (Rowland, 25 October: "I don't know why it'd take 10 to 15
   minutes for my photo to get to one device to another"): the window gaining
   focus or showing again, the device coming back online (askAgainNow), and a
   screen showing the picture asking for it (fetchBlobNow, at most every
   EAGER_MS). The count and the words about it are unchanged. */
const SLOW_MS = 3 * 60_000;
const EAGER_MS = 10_000;
const lastAsked = new Map<string, number>();
/** Whether to skip asking for this file now — exported for its test. `wait` is
 *  how long to leave it since it was last asked (SLOW_MS in the background,
 *  EAGER_MS for a screen that is showing it). */
export function askLater(key: string, now: number, a: { absent: ReadonlySet<string>; since: ReadonlyMap<string, number>; asked: ReadonlyMap<string, number> }, wait = SLOW_MS): boolean {
  if (!a.absent.has(key)) return false;
  const since = a.since.get(key);
  if (since == null || now - since < FRESH_MS) return false;
  const last = a.asked.get(key);
  return last != null && now - last < wait;
}
/** Someone is likely to be waiting for a missing file — the window came back, the
 *  device came online: the next pass asks for each once, whatever its age. */
export function askAgainNow(): void { lastAsked.clear(); }
function downloadShared(uid: string, key: string, owner?: string, mime?: string, wait = SLOW_MS): Promise<'got' | 'absent' | 'failed'> {
  let p = fetching.get(key);
  if (p) return p;
  if (askLater(key, Date.now(), { absent, since: absentSince, asked: lastAsked }, wait)) return Promise.resolve('absent');
  lastAsked.set(key, Date.now());
  p = downloadOne(uid, key, owner, mime).finally(() => fetching.delete(key));
  fetching.set(key, p);
  return p;
}

/** FETCH THIS FILE NOW — a picture or a film on the screen that is not on
 *  this device yet asks for itself (lib/useBlobUrl), rather than waiting for
 *  the queue to reach it. 'got' when it is here now. */
export async function fetchBlobNow(key: string): Promise<'got' | 'absent' | 'failed'> {
  if (await hasBlob(key)) return 'got';
  /* Only once a pass has reached the cloud this session: before that there is
     nobody signed in, or no signal, and asking would only fail — the drain
     after the first pass fetches it, and the screen shows it as it lands. */
  const uid = lastUid;
  if (!uid) return 'failed';
  const r = await getFile(uid, key, await withQueue(q => q.get(key)), EAGER_MS);   // a screen is showing it: ask again soon, not in minutes
  if (r === 'absent') retryAbsentSoon(uid, false);
  return r;
}

/** Fetch everything queued: pictures first, films last. Beside the sync, not
 *  inside it, so a film coming down never holds a record up. */
export async function drainDownloads(uid: string): Promise<void> {
  lastUid = uid;
  if (draining) { drainAgain = true; return; }
  draining = true;
  let gotAny = false;
  try {
    do {
      drainAgain = false;
      const todo = await withQueue(q => [...q].sort(([a], [b]) => Number(isFilm(a)) - Number(isFilm(b))));
      for (const [key, e] of todo) {
        if (await hasBlob(key)) { await withQueue(q => { q.delete(key); countDown(q); }); continue; }
        if ((await getFile(uid, key, e)) === 'got') gotAny = true;
      }
    } while (drainAgain);
  } finally { draining = false; retryAbsentSoon(uid, gotAny); }
}

/* ---------- WHAT HAS ACTUALLY BEEN SENT ----------
 *
 * The push used to choose its rows by comparing each row's own clock against a
 * single wall-clock cursor: `clock(row) > cursor`. That is wrong in a way that
 * is silent, permanent, and invisible from the app: any row whose clock is
 * BELOW the cursor is skipped, and skipped again on every pass afterwards, for
 * ever.
 *
 * And the app deliberately wrote rows with old clocks. Seeded and adopted rows
 * carried a fixed old timestamp precisely so they could never overwrite a real
 * edit made on another device — which also guaranteed they could never be
 * pushed. The result on a real account: every project sat on one phone while
 * the lines, next steps and wins hanging off it synced perfectly, and nothing
 * anywhere said so. It took reading the cloud to find it.
 *
 * So the push does not guess from clocks any more. It REMEMBERS, per row, the
 * clock it last got accepted. A row is sent when its current clock differs from
 * that — true for a row never sent, a row edited, and a row whose clock moved
 * BACKWARDS, and false only for a row genuinely already up there.
 *
 * The map is pruned each pass to the rows that still exist, so hard deletes
 * cannot make it grow for ever. */
const SENT_KEY = 'pushedClocks';
export type Sent = Record<string, number>;
export const sentKey = (kind: SyncKind, id: string) => `${kind}:${id}`;
const readSent = async (): Promise<Sent> => ((await metaGet(SENT_KEY)) as Sent | undefined) ?? {};

/** Does this row still have to go up?
 *
 *  Exported because it is the whole decision, and the whole decision is what
 *  went wrong: the old one was `clock > cursor`, which answered NO for ever to
 *  anything written with an old clock. This answers it from what was actually
 *  accepted, so the only row it skips is one already up there at this exact
 *  clock. A clock that moved backwards still counts as a change. */
export const needsPush = (sent: Sent, kind: SyncKind, id: string, clock: number): boolean =>
  sent[sentKey(kind, id)] !== clock;

/** Does a row from the cloud replace the one we hold?
 *
 *  CAUSALITY BEFORE CLOCKS. `pushed` means the cloud already accepted our copy
 *  (sent records its clock). If it now holds something different, that was
 *  written after ours — whatever the two devices' clocks say. The old rule
 *  compared wall clocks only, so a phone ten minutes fast made every later
 *  edit from the laptop lose, and a device a year fast produced rows nobody
 *  could ever update. Only a row with UNPUSHED changes keeps itself when its
 *  clock is the newer one: there, "newer" is the only fact we have, and the
 *  edit on one side is lost either way — the remaining, documented risk. */
export const remoteWins = (localClock: number, remoteClock: number, pushed: boolean): boolean => {
  if (remoteClock === localClock) return false;          // our own echo
  if (pushed) return true;                               // written after what the cloud took from us
  return remoteClock > localClock;                       // both changed: the clock decides
};

/** Drop what no longer exists, so a lifetime of deletes cannot grow the record
 *  without bound. `alive` must hold every row of every kind — the pass visits
 *  them all, so anything missing from it is genuinely gone. */
export function pruneSent(sent: Sent, alive: Set<string>): Sent {
  for (const key of Object.keys(sent)) if (!alive.has(key)) delete sent[key];
  return sent;
}

/* ---------- THE LAST COPY BOTH SIDES AGREED ON ----------
 *
 * Last-write-wins was decided per ROW, and a row is a whole test. So the
 * phone typed the result and sent it; the laptop, with no signal, filled in
 * who the test was done with; and when the laptop came back its copy — newer
 * by the clock — went up whole, with the old result in it. The phone's result
 * was gone from every device, and nobody was told: the phone's edit had been
 * accepted, so it was not "replaced"; the laptop's had won, so it was not
 * either (scripts/sync-two-devices.mjs, scenario 4).
 *
 * Two edits to DIFFERENT boxes are not a conflict. To tell them apart this
 * device keeps, per row, the cloud's copy as it last agreed with it — taken
 * from the pull, and from every push the cloud accepted. When a row comes down
 * that this device has also changed, each column is asked who moved it:
 * only us → ours; only them → theirs; both, to the same → either; both, to
 * different things → the newer clock, and the loser is named. A list of
 * photos and clips is merged by id, so a clip filmed offline and a photo
 * added on the laptop both survive. The merged row is stamped now and pushed,
 * so every device ends on the same copy.
 *
 * Kept in `meta` under `base:<kind>:<id>` — no new store, so no version bump —
 * and pruned with the rows. A row with no base yet (synced before this) falls
 * back to the old rule, remoteWins(), and v5 re-pulls once to give every row
 * one. */
const BASE_PREFIX = 'base:';
const baseKey = (kind: SyncKind, id: string) => `${BASE_PREFIX}${kind}:${id}`;
type CloudRow = Record<string, unknown>;
/* The base keeps the cloud's `rev` — the version of the copy both sides last
   agreed. It used to be stripped as a transport column; the push is now
   conditional on it (below), so it is the one column the base must carry.
   Never an edit (NOT_AN_EDIT), so no merge reads it. */
async function baseGet(kind: SyncKind, id: string): Promise<CloudRow | undefined> {
  return (await metaGet(baseKey(kind, id))) as CloudRow | undefined;
}
async function basePut(kind: SyncKind, id: string, row: CloudRow): Promise<void> {
  await metaPut(baseKey(kind, id), row);
}
async function baseDel(kind: SyncKind, id: string): Promise<void> {
  await (await getDB()).delete('meta', baseKey(kind, id));
}
async function basePrune(alive: Set<string>): Promise<void> {
  const db = await getDB();
  const keys = await db.getAllKeys('meta', IDBKeyRange.bound(BASE_PREFIX, `${BASE_PREFIX}￿`));
  const gone = keys.filter(k => !alive.has(String(k).slice(BASE_PREFIX.length)));
  if (!gone.length) return;
  const tx = db.transaction('meta', 'readwrite');
  for (const k of gone) await tx.store.delete(k);
  await tx.done;
}

/* Columns that are the transport's, not anybody's edit. owner_id among them:
   several mappers stamp it with whoever pushes, so it differs from the
   cloud's without anybody having changed anything. */
const NOT_AN_EDIT = new Set(['rev', 'updated_at', 'owner_id']);
const same = (a: unknown, b: unknown) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);
/** Every column we would send matches theirs — nothing but transport differs. */
const sameEdits = (mine: CloudRow, theirs: CloudRow): boolean =>
  Object.keys(mine).every(col => NOT_AN_EDIT.has(col) || same(mine[col], theirs[col]));
const isIdList = (v: unknown): v is { id: string }[] =>
  Array.isArray(v) && v.every(x => !!x && typeof x === 'object' && typeof (x as { id?: unknown }).id === 'string');
const isStringList = (v: unknown): v is string[] => Array.isArray(v) && v.every(x => typeof x === 'string');

/** Who is in the room, named on two devices. A name one side added stays. A name one side took off stays off. */
function mergeNames(base: string[], mine: string[], theirs: string[]): string[] {
  const had = new Set(base);
  const mineHas = new Set(mine);
  const out: string[] = [];
  const seen = new Set<string>();
  const push = (name: string) => {
    if (seen.has(name)) return;
    seen.add(name);
    out.push(name);
  };
  for (const name of theirs) if (mineHas.has(name) || !had.has(name)) push(name);
  for (const name of mine) if (!seen.has(name) && !had.has(name)) push(name);
  return out;
}

/** Two edits to one list of photos/clips/files — or a performance run's
 *  products (lib/run): everything either side added, nothing either side
 *  removed, and each entry asked who moved it, as a column is — so numbers
 *  put in for one product on the phone and another product's on the laptop
 *  both stay. Only an entry both changed goes to the newer. */
function mergeList(base: { id: string }[], mine: { id: string }[], theirs: { id: string }[], mineNewer: boolean): { id: string }[] {
  const b = new Set(base.map(x => x.id));
  const bm = new Map(base.map(x => [x.id, x]));
  const m = new Map(mine.map(x => [x.id, x]));
  const t = new Set(theirs.map(x => x.id));
  const out = theirs
    .filter(x => m.has(x.id) || !b.has(x.id))                       // not removed by us
    .map(x => {
      const my = m.get(x.id);
      if (!my || same(my, bm.get(x.id)) || same(my, x)) return x;    // we did not touch it
      if (same(x, bm.get(x.id))) return my;                          // only we did
      /* both: the newer — except a cause's whys (FC-148, the why tree): each side's added branches are
         kept, merged by id one level down, so two devices drilling one cause both keep what they added */
      const pick = mineNewer ? my : x;
      const bw = (bm.get(x.id) as { whys?: unknown } | undefined)?.whys;
      const mw = (my as { whys?: unknown }).whys, tw = (x as { whys?: unknown }).whys;
      if (isIdList(mw) && isIdList(tw)) return { ...pick, whys: mergeList(isIdList(bw) ? bw : [], mw, tw, mineNewer) } as { id: string };
      return pick;
    });
  for (const x of mine) if (!t.has(x.id) && !b.has(x.id)) out.push(x); // added by us
  return out;
}

const isPlain = (v: unknown): v is CloudRow => !!v && typeof v === 'object' && !Array.isArray(v);

/** A study row as the merge sees it: walk stops carry ids, including ones saved before they did. */
function mergeReady(kind: SyncKind, row: CloudRow): CloudRow {
  if (kind !== 'studies' || !isPlain(row.facts)) return row;
  const facts = stampWalkFacts(row.facts);
  return facts === row.facts ? row : { ...row, facts };
}

/** Three-way merge of one row, column by column. `mine` carries this
 *  device's unsent edit, `theirs` the cloud's newer copy, `base` what both
 *  last agreed. Returns the merged row, whether anything of ours is in it
 *  that the cloud has not got, and the columns where both changed and our
 *  value lost. `nested` names object columns merged one level down, key by
 *  key, the same way (a study's facts: EntityMap.nested). Exported for the
 *  tests; it is the whole decision. */
export function mergeRows(base: CloudRow, mine: CloudRow, theirs: CloudRow, mineNewer: boolean, nested?: readonly string[]):
  { row: CloudRow; ours: boolean; lost: string[] } {
  const row: CloudRow = { ...theirs };
  const lost: string[] = [];
  let ours = false;
  /* Only what this build writes: a column the cloud has and this mapper does
     not send (a legacy one) is nobody's edit here, and stays as theirs. */
  for (const col of Object.keys(mine)) {
    if (NOT_AN_EDIT.has(col)) continue;
    const b = base[col], m = mine[col], t = theirs[col];
    if (same(m, b) || same(m, t)) continue;                          // we did not move it, or moved it to theirs
    if (same(t, b)) { row[col] = m; ours = true; continue; }          // only we moved it
    if(col === 'sources' && Array.isArray(m) && Array.isArray(t)) {
      const keyed=(v:unknown)=>actionSourcesOfJSON(v).map(source=>({id:sourceKey(source),source}));
      row[col]=actionSourcesToJSON(mergeList(keyed(b),keyed(m),keyed(t),mineNewer).map(x=>(x as {id:string;source:ActionSource}).source));
      ours=ours || !same(row[col],t);continue;
    }
    if(col === 'linked_obs_ids' && Array.isArray(m) && Array.isArray(t) && [...m,...t].some(x=>typeof x === 'string' && x.startsWith(ACTION_SOURCE_TAG))) {
      const tags=(v:unknown)=>Array.isArray(v) ? v.filter((x):x is string=>typeof x === 'string' && x.startsWith(ACTION_SOURCE_TAG)).map(id=>({id})) : [];
      const sourceTags=mergeList(tags(b),tags(m),tags(t),mineNewer).map(x=>x.id);
      const other=(mineNewer ? m : t).filter(x=>typeof x !== 'string' || !x.startsWith(ACTION_SOURCE_TAG));
      row[col]=[...other,...sourceTags];ours=ours || !same(row[col],t);continue;
    }
    if (isIdList(m) && isIdList(t)) {                                 // both moved a list: keep both sides' additions
      row[col] = mergeList(isIdList(b) ? b : [], m, t, mineNewer);
      ours = ours || !same(row[col], t);
      continue;
    }
    if ((col === 'room' || col === 'previousMeetingRoom') && isStringList(m) && isStringList(t)) {
      row[col] = mergeNames(isStringList(b) ? b : [], m, t);
      ours = ours || !same(row[col], t);
      continue;
    }
    if (nested?.includes(col) && isPlain(m) && isPlain(t)) {         // both moved an object of lists: one level down
      const keys = [...new Set([...Object.keys(m), ...Object.keys(t)])];
      const inner = mergeRows(isPlain(b) ? b : {}, Object.fromEntries(keys.map(k => [k, m[k]])), t, mineNewer);
      row[col] = inner.row;
      ours = ours || !same(inner.row, t);
      if (inner.lost.length) lost.push(col);
      continue;
    }
    if (mineNewer) { row[col] = m; ours = true; } else lost.push(col);
  }
  return { row, ours, lost };
}

/** An old mapper may have advanced its cursor while discarding these newly understood fields.
 * Preserve the actual task edits/clock; fill only metadata that build could not read. */
export function hydrateActionMetadata(kind:SyncKind,local:CloudRow,remote:CloudRow):CloudRow {
  if(kind !== 'pace_todos' && kind !== 'tests')return local;
  const fields=kind === 'pace_todos' ? ['standalone','workspaceId','clientName','ownerId','sources'] : ['sources'];
  const missing=fields.filter(k=>!Object.prototype.hasOwnProperty.call(local,k));
  if(!missing.length)return local;
  const incoming=MAPS[kind].fromRow(remote) as CloudRow;
  const patch=Object.fromEntries(missing.map(k=>[k,incoming[k]]));
  // A first edit in the upgraded app may already have added an empty source list.
  if(kind==='pace_todos' && !Object.prototype.hasOwnProperty.call(local,'standalone'))patch.sources=withActionSources(actionSourcesOfJSON(local.sources),actionSourcesOfJSON(incoming.sources));
  return {...local,...patch};
}

/* ---------- one-time re-baseline per engine version ----------
 * Devices that synced under the old engine carry cursors advanced past rows
 * the old clock-skew bug silently skipped — new code alone doesn't heal them.
 * On the first sync after an engine change, reset the cursors so this device
 * re-pulls and re-pushes EVERYTHING once, automatically. (The `uploaded` set
 * is kept: media already in the cloud isn't re-sent; upserts are idempotent.)
 * Nobody should ever be told to press a repair button for our migration. */
/* v4: the push tracks what it sent instead of trusting a clock. Every device
   re-baselines once, which is what finally lifts the rows the old filter had
   stranded — including projects that had never reached the cloud at all.
   v5: rows carry the copy both sides last agreed (see mergeRows) — one full
   re-pull gives every row one, rows only, never the files.
   v6: that copy carries the cloud's rev, and the push is conditional on it
   (never over somebody else's write) — one full re-pull gives every base its
   rev, so no row goes up unguarded.
   v7: re-read action/test source and task placement metadata that an older
   mapper could omit from its local cache. Hydrate missing metadata before
   echo/conflict checks; absence in an old cache is not a deliberate edit. */
const ENGINE_VERSION = 7;
let migrationDone: Promise<void> | null = null;
function ensureMigrated(): Promise<void> {
  migrationDone ??= (async () => {
    const v = (await metaGet('engineVersion')) as number | undefined;
    if (v === ENGINE_VERSION) return;
    await setSyncCursor(0);
    await metaPut(REV_KEY, {});
    await metaPut('engineVersion', ENGINE_VERSION);
  })();
  /* A failed read must not be remembered as done-for-ever: let the next pass
     try again. */
  migrationDone.catch(() => { migrationDone = null; });
  return migrationDone;
}

/** The projects this person may only read (supabase/ACCESS_LEVELS.sql). A
 *  cloud without the column, or no signal, is none: everything goes, as before. */
async function readOnlyProjects(email: string): Promise<Set<string>> {
  if (!supabase || !email) return new Set();
  const { data, error } = await supabase.from('project_members').select('project_id').eq('email', email.toLowerCase()).eq('access', 'client');
  if (error || !data) return new Set();
  return new Set((data as { project_id: string }[]).map(r => r.project_id));
}
/* The last answer, for counting what is unsent when a pass cannot ask. */
let lastClientOf = new Set<string>();

/** WORK ON THIS DEVICE THE CLOUD HAS NOT GOT: rows changed since the cloud
 *  last accepted them, and deletes not yet sent. "Everything is backed up"
 *  was said whenever no FILE was waiting, so a phone with a morning's typing
 *  and no signal said it too — and Sign out believed it. A client's own rows
 *  are not counted: they stay home by design (see the push). */
async function countUnsent(sent: Sent): Promise<number> {
  let n = (await listTombstones()).length;
  for (const kind of SYNC_KINDS) {
    const map = MAPS[kind];
    for (const local of await rawAll(kind)) {
      if (!needsPush(sent, kind, local.id as string, map.clock(local))) continue;
      const pid = kind === 'projects' ? local.id : (local as { projectId?: unknown }).projectId;
      if (lastClientOf.has(String(pid))) continue;
      n++;
    }
  }
  return n;
}

/* Files the cloud refused as too big, key → bytes. Persisted: retrying one is
   a deliberate act (Repair sync), not something every pass does. */
const TOO_BIG_KEY = 'tooBig';

/** Send these files again — made small enough for the cloud on this device
 *  (cloud/CloudPanel, "Make them fit"). Waits out a pass already running,
 *  which would otherwise write its own list of refused files back over this. */
export async function sendAgain(keys: string[]): Promise<void> {
  const waitUntil = Date.now() + 10_000;
  // eslint-disable-next-line no-unmodified-loop-condition
  while (running && Date.now() < waitUntil) await new Promise(r => setTimeout(r, 300));
  const big = await readTooBig();
  for (const k of keys) big.delete(k);
  await metaPut(TOO_BIG_KEY, Object.fromEntries(big));
  const pending = await keySet('pendingUploads');
  for (const k of keys) pending.add(k);
  await keySetPut('pendingUploads', pending);
  await syncNow();
}
async function readTooBig(): Promise<Map<string, number>> {
  const m = (await metaGet(TOO_BIG_KEY)) as Record<string, number> | undefined;
  return new Map(Object.entries(m ?? {}));
}

/* ---------- the sync ---------- */
/* A SHORT RECORD OF WHAT THE ENGINE DECIDED, this session: each pass, and
   for each row it pulled or pushed, what it did and why (echo, merged, ours
   kept, theirs taken, accepted, moved under us, refused). Read by the
   two-device harness when a scenario fails, so a lost edit names the pass
   that lost it, instead of being guessed at from the end state. */
const trace: string[] = [];
const tr = (s: string): void => { trace.push(`${new Date().toISOString().slice(11, 23)} ${s}`); if (trace.length > 600) trace.splice(0, trace.length - 600); };
export const syncTrace = (): string[] => [...trace];
const short = (id: unknown): string => String(id).slice(0, 8);
let running = false;
let runQueued = false;
export async function syncNow(): Promise<void> {
  if (!cloudConfigured || !supabase) return;
  if (running) { runQueued = true; return; } // a write mid-sync re-runs at the end, not never
  /* TAKEN BEFORE THE FIRST AWAIT. It was set after two of them — the engine
     check and the user lookup, which went to the server — so a write and the
     focus kick landing together both got past the check above and ran two
     passes at once: every file uploaded twice, each pass's record of what was
     sent overwriting the other's (seen in the harness: one photo sent four
     times in the same second). Nothing may sit between this and the try: a
     throw there would leave `running` true for ever, and the device would
     silently stop syncing until it was reloaded. */
  running = true;
  const startedAt = Date.now();
  let sentNow: Sent | null = null;
  try {
    await ensureMigrated();
    const me = await sessionUser();
    if (!me) { set({ state: 'signedout' }); return; }
    const uid = me.id;
    set({ state: 'syncing', error: undefined });
    tr('pass start');
    /* THIS DEVICE'S OWN BUSINESS, made before anybody signed in, becomes this person's before anything is sent (src/org/orgStore) — a
       business is never sent under the device's placeholder id. */
    await adoptLocalBusiness(me).catch(e => tr(`business not adopted: ${String(e)}`));
    const cursor = await getSyncCursor();       // the LEGACY PULL cursor only — the push no longer reads it
    const sent = sentNow = await readSent();
    const overwritten = await readOverwritten();
    const overwrittenBefore = overwritten.length;
    const uploaded = await keySet('uploaded');
    for (const k of await keySet(FROM_CLOUD_KEY)) uploaded.add(k);   // came down, so already up
    const wantedUploads = await keySet('pendingUploads');   // prior failures — retried AFTER the rows
    const tooBig = await readTooBig();

    /* ROWS BEFORE BLOBS — and the media retry queue LAST.
     *
     * This used to be the first thing a pass did: re-upload every blob that had
     * failed before, then get on with the data. It reads like politeness to the
     * retry queue and it is actually a hostage situation. A walk is tens of
     * megabytes; a project row is a few hundred bytes. One video that will not
     * go up — a phone on mobile data, an app backgrounded thirty seconds in —
     * spends the entire pass, the pass never reaches the rows, nothing is
     * recorded as sent, and the next pass starts again on the same video.
     *
     * That is a device that syncs for a day and pushes nothing, while the app
     * says it is backing up, truthfully, because it is: it is backing up a film.
     *
     * A blob can wait. A row that exists on one phone and nowhere else cannot.
     * The retry queue now runs at the END of the pass, after every row is up.
     */

    // ---- PUSH tombstones FIRST ----
    // A local delete is a decision this device has already made, so it has to
    // reach the cloud BEFORE we accept cloud state. Pushed after the pull (as
    // it was), the pull re-inserted the very row being deleted — its cloud copy
    // still had deleted_at null, so applyRemote treated it as a new row and
    // rawPut it back. That is the deleted workspace reappearing on Home.
    /* NOTHING IN A PASS THROWS FOR ONE KIND'S SAKE. A tombstone push that
       hit a table the cloud did not have yet used to throw here, first thing,
       every pass, for ever: nothing pulled, nothing pushed, for every kind,
       while the status said "error" and the rows typed on the floor sat on
       the phone. The same for one rejected row of an early kind stalling
       tests and test_items, which come last. A kind that fails is noted and
       skipped; the pass carries on; the first failure is what the status
       shows at the end. Tombstones and rows that did not go are still there
       next pass.
       The one exception is NO CONNECTION AT ALL: then every kind would fail
       the same way, and twenty-two "refused" lines would be twenty-two lies.
       The pass stops, says it is waiting for a signal, and counts what is
       waiting. */
    let firstError: string | undefined;
    const tombs = await listTombstones();
    const tombstoned = new Set(tombs.map(t => `${t.kind}:${t.id}`));
    if (tombs.length) {
      const byKind = new Map<SyncKind, string[]>();
      for (const t of tombs) byKind.set(t.kind, [...(byKind.get(t.kind) ?? []), t.id]);
      const cleared: string[] = [];
      for (const [kind, ids] of byKind) {
        let ok = true;
        for (let i = 0; i < ids.length && ok; i += CHUNK) {
          const part = ids.slice(i, i + CHUNK);
          const { error } = await supabase.from(kind).update({ deleted_at: startedAt, updated_at: startedAt }).in('id', part);
          if (error) {
            ok = false;
            if (isNoConnection(error)) throw new NoConnection(error.message);
            if ((isMissingTable(error) || isMissingColumn(error)) && !missingQuietly(kind, error)) set({ schemaOutdated: true });
            else firstError ??= `tombstone ${kind}: ${error.message}`;
          }
        }
        if (ok) cleared.push(...ids);
      }
      if (cleared.length) await clearTombstones(cleared);
    }

    // ---- PULL: everything with a rev this device hasn't seen. Keyset-paged
    //      (cursor = last rev of the page), so rows moving mid-pull can't cause
    //      offset skips, and the cursor is pure server truth. ----
    const revs = await revCursors();
    /* ONE ROW FROM THE CLOUD, APPLIED HERE. The local copy is read live, never
       from a list made when the pull began: a row written on this device
       after that list was made is a real edit, and it was taken for "no local
       row" and written over. Shared by the pull and by the push, for a row
       the cloud moved under it (below). */
    const applyRemote = async (kind: SyncKind, r: Record<string, unknown>, tries = 0): Promise<void> => {
      const map = MAPS[kind];
      const id = r.id as string;
      let localRow = await rawGet(kind, id);
      if (r.deleted_at != null) { if (localRow) { tr(`pull ${kind} ${short(id)} deleted there, gone here`); await applyRemoteDelete(kind, id); } return; }
      // Deleted here this pass — never resurrect it, even if the tombstone
      // push above failed (it stays queued and retries next run).
      if (tombstoned.has(`${kind}:${id}`)) return;
      const localClock = localRow ? map.clock(localRow) : -1;
      const remoteClock = Number(r.updated_at);
      const key = sentKey(kind, id);
      /* Written only if nothing was saved here since the row was read; else
         read it again and merge again. After three tries the row kept changing:
         leave this device's copy and say so. Forcing the cloud copy on top
         used to replace an edit and still report the sync as finished. */
      if (tries >= 3) {
        if (localRow) overwritten.push({ kind, id, title: titleOf(localRow), at: Date.now() });
        tr(`pull ${kind} ${short(id)} left as it is: it kept changing while syncing`);
        return;
      }
      const still = (cur: Record<string, unknown> | undefined) => (cur ? map.clock(cur) : -1) === localClock;
      let lostHere = false;

      if (localRow) {
        const hydrated=hydrateActionMetadata(kind,localRow,r);
        if(hydrated !== localRow){
          if(!(await rawPutIf(kind,hydrated,still)))return applyRemote(kind,r,tries+1);
          localRow=hydrated;
        }
        /* BOTH CHANGED IT: merge column by column against the copy both
           last agreed (mergeRows, above). Without that copy, the old rule. */
        const base = needsPush(sent, kind, id, localClock) ? await baseGet(kind, id) : undefined;
        /* Our own echo: now agreed. The same clock with a different copy is
           not an echo — another device's edit that happens to share this
           one's millisecond, merged below (it used to be taken for an echo
           and our whole copy pushed over theirs). A copy that matches ours
           stays an echo and keeps its place in the push queue, which is what
           Repair sync relies on to send everything again. */
        if (remoteClock === localClock && (!base || sameEdits(map.toRow(localRow, uid), r))) {
          tr(`pull ${kind} ${short(id)} our echo, rev ${r.rev}`);
          await basePut(kind, id, r); return;
        }
        if (base) {
          const { row, ours, lost } = mergeRows(mergeReady(kind, base), map.toRow(localRow, uid), mergeReady(kind, r), localClock > remoteClock, map.nested);
          if (ours) {
            /* Something of ours is in it that the cloud has not got: stamp
               it newer than both, and leave it unsent so the push takes it.
               The agreed copy moves to theirs only once the merge is written
               — a retry must merge against the copy this merge was made from. */
            row.updated_at = Math.max(Date.now(), localClock + 1, remoteClock + 1);
            const incoming = map.fromRow(row);
            const merged = kind === 'workspaces' ? { schemaVersion: 1, ...localRow, ...incoming } : incoming;
            if (!(await rawPutIf(kind, merged as Record<string, unknown>, still))) return applyRemote(kind, r, tries + 1);
            await basePut(kind, id, r);
            if (lost.length) overwritten.push({ kind, id, title: titleOf(localRow), at: Date.now() });
            tr(`pull ${kind} ${short(id)} merged, ours kept${lost.length ? ` (lost ${lost.join(',')})` : ''}: local ${localClock} + cloud ${remoteClock} rev ${r.rev}`);
            return;
          }
          if (lost.length) lostHere = true;
          /* Nothing of ours survives that the cloud lacks: take theirs, below. */
        } else {
          /* Our own echo, or a row we hold the newer copy of: keep ours and
             fetch any blob it is missing. The rule is remoteWins(), above.
             Its files are the end-of-pass sweep's business, not this row's. */
          if (!remoteWins(localClock, remoteClock, sent[key] === localClock)) { tr(`pull ${kind} ${short(id)} ours kept: local ${localClock} over cloud ${remoteClock}`); return; }
          /* A newer copy is about to replace an edit this device never got
             to push. The loser is told, once, by name. */
          if (needsPush(sent, kind, id, localClock)) lostHere = true;
        }
      }

      const incoming = map.fromRow(r);
      // workspaces: preserve device-only fields (running timer, last route, version)
      const merged = kind === 'workspaces' ? { schemaVersion: 1, ...(localRow ?? {}), ...incoming } : incoming;
      if (!(await rawPutIf(kind, merged as Record<string, unknown>, still))) return applyRemote(kind, r, tries + 1);
      await basePut(kind, id, r);
      if (lostHere && localRow) overwritten.push({ kind, id, title: titleOf(localRow), at: Date.now() });
      tr(`pull ${kind} ${short(id)} ${localRow ? `theirs taken${lostHere ? ', ours lost and named' : ''}` : 'new here'}: cloud ${remoteClock} rev ${r.rev}`);
      /* What we now hold IS the cloud's copy: say so, or the push phase would
         send it straight back up as if it were ours, bumping rev and making
         every other device pull it again — an echo for each edit. */
      Object.assign(sent, { [key]: map.clock(merged as Record<string, unknown>) });
    };

    for (const kind of SYNC_KINDS) {
      // Missing table is decided here so the legacy pass below doesn't ask again
      // for a table that isn't there.
      let absent = false;
      if (!noRev.has(kind)) {
        const started = revs[kind] ?? 0;
        let since = started;
        for (;;) {
          const { data, error } = await supabase.from(kind).select('*')
            .gt('rev', since).order('rev', { ascending: true }).limit(PAGE);
          if (error) {
            if (isNoConnection(error)) throw new NoConnection(error.message);
            if (isMissingTable(error)) { absent = true; if (!missingQuietly(kind, error)) set({ schemaOutdated: true }); break; } // its SQL not run yet — skip this kind
            if (isMissingRev(error)) { noRev.add(kind); set({ schemaOutdated: true }); break; }
            /* One kind the cloud will not give us is that kind's problem —
               it used to throw here and every kind after it went unpulled
               AND unpushed. What it gave before the failure is kept. */
            firstError ??= `pull ${kind}: ${error.message}`;
            break;
          }
          const remotes = (data ?? []) as Record<string, unknown>[];
          for (const r of remotes) await applyRemote(kind, r);
          if (remotes.length) since = Number(remotes[remotes.length - 1].rev) || since;
          if (remotes.length < PAGE) break;
        }
        // Only when the rev pass actually ran — advancing this kind's rev cursor
        // after falling back would mark rows as seen that were never fetched.
        if (!noRev.has(kind) && !absent && since !== started) await advanceRev(kind, started, since);
      }
      if (noRev.has(kind) && !absent) {
        // Legacy pull (pre-upgrade cloud): device-clock cursor. Works, but clock
        // skew between devices can skip rows — hence the upgrade nudge in status.
        for (let from = 0; ; from += PAGE) {
          const { data, error } = await supabase.from(kind).select('*')
            .gt('updated_at', cursor)
            .order('updated_at', { ascending: true }).order('id', { ascending: true })
            .range(from, from + PAGE - 1);
          if (error) {
            if (isNoConnection(error)) throw new NoConnection(error.message);
            if (isMissingTable(error)) { if (!missingQuietly(kind, error)) set({ schemaOutdated: true }); break; }
            firstError ??= `pull ${kind}: ${error.message}`;
            break;
          }
          const remotes = (data ?? []) as Record<string, unknown>[];
          for (const r of remotes) await applyRemote(kind, r);
          if (remotes.length < PAGE) break;
        }
      }
    }

    /* Rows the pull just took from the cloud are recorded as accepted before
       the push looks at them (see applyRemote). */
    await metaPut(SENT_KEY, sent);

    // ---- PUSH: every row whose clock differs from the one we last got
    //      accepted for it. Never a comparison against a wall clock. ----
    for (const [key, refusal] of refusedMedia) if (refusal.next + 300000 < Date.now()) refusedMedia.delete(key);
    const attemptedUploads = new Set<string>();
    const wanted = new Set<string>(wantedUploads);
    const alive = new Set<string>();          // every row still here, for the prune
    const liveBlobs = new Set<string>();      // every blob a live row names, for the other prune
    const named = new Map<string, DownEntry>(); // …and who took it, for fetching it
    const refused: NonNullable<SyncStatus['refused']> = [];
    let unsent = 0;
    let moved = 0;        // rows the cloud moved under us twice in one pass: sent on the next
    /* A CLIENT'S ROWS STAY HOME (lib/access, supabase/ACCESS_LEVELS.sql). A
       client may read a project and change nothing; the cloud refuses their
       writes, and one refused row holds back every row after it of that kind.
       The screens offer a client nothing to change, so this only ever catches
       a stray local write — and keeps it from stalling the pass. */
    const clientOf = lastClientOf = await readOnlyProjects(me.email);
    for (const kind of SYNC_KINDS) {
      const map = MAPS[kind];
      const batch: { key: string; clock: number; row: Record<string, unknown>; local: Record<string, unknown> }[] = [];
      for (const local of await rawAll(kind)) {
        const key = sentKey(kind, local.id as string);
        alive.add(key);
        for (const m of map.mediaKeys(local)) {
          liveBlobs.add(m.key);
          if (m.mime) mimes.set(m.key, m.mime);
          named.set(m.key, { owner: m.owner, mime: m.mime });
        }
        const clock = map.clock(local);
        if (needsPush(sent, kind, local.id as string, clock)) {
          const row = map.toRow(local, uid);
          if (clientOf.has(String(kind === 'projects' ? row.id : row.project_id))) continue;
          batch.push({ key, clock, row, local });
        }
      }
      if (!batch.length) continue;

      /* NEVER OVER SOMEBODY ELSE'S WRITE. The cloud's upsert is last-writer-
         wins: two devices that edited one row within the same moment both
         pulled, both found nothing new, and both wrote — the second write
         replaced the first whole, and the first device, its write accepted,
         took the cloud's copy as newer on its next pull and never sent its
         edit again. A reading added on the phone was gone from every device,
         silently (scripts/sync-two-devices.mjs, scenario 10, twice under the
         gate). So a row this device holds the cloud's copy of goes up ONLY
         IF the cloud still holds that copy — by its rev, server-assigned on
         every write (supabase/SYNC_UPGRADE.sql) — and a row the cloud moved
         under us is pulled, merged with ours (applyRemote) and sent again
         against the copy we now hold. A row the cloud has never had goes as
         before, in a batch. */
      type Push = typeof batch[number];
      const accepted: (Push & { rev?: number })[] = [];
      const acceptedKeys = new Set<string>();
      const took = (b: Push, rep?: Record<string, unknown>) => {
        const rev = Number(rep?.rev);
        accepted.push({ ...b, ...(Number.isFinite(rev) && rev > 0 ? { rev } : {}) });
        acceptedKeys.add(b.key);
        tr(`push ${kind} ${short(b.row.id)} accepted${Number.isFinite(rev) && rev > 0 ? ` rev ${rev}` : ''}`);
      };
      let refusedRows = 0, refusedMessage = '';
      let settled = 0;      // rows the pull-and-merge below settled with nothing of ours left to send
      const fresh: Push[] = [], edits: (Push & { baseRev: number })[] = [];
      for (const b of batch) {
        const rev = noRev.has(kind) ? NaN : Number((await baseGet(kind, b.row.id as string))?.rev);
        if (Number.isFinite(rev) && rev > 0) edits.push({ ...b, baseRev: rev }); else fresh.push(b);
      }
      const want = noRev.has(kind) ? 'id' : 'id, rev';
      let stop = false;           // this kind's SQL is missing in the cloud: nothing more of it goes this pass
      for (let i = 0; i < fresh.length && !stop; i += CHUNK) {
        const slice = fresh.slice(i, i + CHUNK);
        const { data, error } = await supabase.from(kind).upsert(slice.map(b => b.row), { onConflict: 'id' }).select(want);
        if (!error) {
          const reps = new Map(((data as unknown as Record<string, unknown>[] | null) ?? []).map(x => [String(x.id), x]));
          for (const b of slice) took(b, reps.get(b.row.id as string));
          continue;
        }
        if (isNoConnection(error)) throw new NoConnection(error.message);
        if (isMissingTable(error) || isMissingColumn(error)) {
          // rows for this kind wait for their SQL. Nothing is recorded as sent,
          // so they simply go again next pass — no cursor to hold back.
          if (!missingQuietly(kind, error)) {
            refused.push({ kind, rows: fresh.length - i + edits.length, message: error.message });
            set({ schemaOutdated: true });
          }
          stop = true; break;
        }
        /* ONE BAD ROW IS ONE BAD ROW. An upsert is one statement: a single
           row a policy refuses fails the whole slice — up to two hundred of
           them, every finding written after it, every pass, until somebody
           fixed the one. Asked again one at a time, everything the cloud
           will take goes, and only what it will not stays, counted. */
        for (const b of slice) {
          const one = await supabase.from(kind).upsert([b.row], { onConflict: 'id' }).select(want);
          if (!one.error) { took(b, ((one.data as unknown as Record<string, unknown>[] | null) ?? [])[0]); continue; }
          if (isNoConnection(one.error)) throw new NoConnection(one.error.message);
          refusedRows++;
          refusedMessage ||= one.error.message;
          tr(`push ${kind} ${short(b.row.id)} refused: ${one.error.message.slice(0, 80)}`);
        }
      }
      /* The rows the cloud has a copy of: each on its own, against that copy. */
      for (const b of edits) {
        if (stop) break;
        let cur: Push = b, onRev = b.baseRev;
        for (let attempt = 0; attempt < 2; attempt++) {
          const { data, error } = await supabase.from(kind).update(cur.row).eq('id', cur.row.id as string).eq('rev', onRev).select(want);
          if (error) {
            if (isNoConnection(error)) throw new NoConnection(error.message);
            if (isMissingTable(error) || isMissingColumn(error)) {
              if (!missingQuietly(kind, error)) { refused.push({ kind, rows: 1, message: error.message }); set({ schemaOutdated: true }); }
              stop = true; break;
            }
            refusedRows++; refusedMessage ||= error.message;
            tr(`push ${kind} ${short(cur.row.id)} refused: ${error.message.slice(0, 80)}`);
            break;
          }
          const rows = (data as unknown as Record<string, unknown>[] | null) ?? [];
          if (rows.length) { took(cur, rows[0]); break; }
          /* MOVED UNDER US: somebody's write landed since we last agreed. */
          tr(`push ${kind} ${short(cur.row.id)} moved under us (not at rev ${onRev}): pull it, merge, send again`);
          const got = await supabase.from(kind).select('*').eq('id', cur.row.id as string).limit(1);
          if (got.error) { if (isNoConnection(got.error)) throw new NoConnection(got.error.message); moved++; break; }
          const theirs = ((got.data as Record<string, unknown>[] | null) ?? [])[0];
          /* gone from the cloud (a hard delete by hand): the base kept its
             rev, so the row was retried as an edit every pass and never went
             fresh — the base goes, and it is inserted next pass
             (docs/UPGRADE-AUDIT.md R3) */
          if (!theirs) { await baseDel(kind, cur.row.id as string); moved++; break; }
          await applyRemote(kind, theirs);
          const now = await rawGet(kind, cur.row.id as string);
          const nowClock = now ? map.clock(now) : -1;
          if (!now || !needsPush(sent, kind, cur.row.id as string, nowClock)) { settled++; break; }   // theirs taken whole, or the row went: nothing of ours left to send
          cur = { key: cur.key, clock: nowClock, row: map.toRow(now, uid), local: now };
          onRev = Number(theirs.rev);
          if (attempt === 1) moved++;                        // twice in one pass: another pass follows
        }
      }
      if (refusedRows) {
        refused.push({ kind, rows: refusedRows, message: refusedMessage });
        firstError ??= `push ${kind}: ${refusedMessage}`;
      }
      // Recorded ONLY on an accepted write, and persisted per kind so a later
      // kind failing cannot lose the work the earlier ones just did. The base
      // is what the cloud now holds: our row, at the rev it gave it.
      for (const b of accepted) { sent[b.key] = b.clock; await basePut(kind, b.row.id as string, b.rev ? { ...b.row, rev: b.rev } : b.row); }
      unsent += batch.length - accepted.length - settled;
      await metaPut(SENT_KEY, sent);

      /* The blobs this kind's rows point at, once the rows themselves are safe.
         It used to run before the upsert, so that a row never named a blob the
         cloud did not have yet. The cost of that ordering was the whole pass
         (see above); the cost of this one is a device that pulls the row first
         seeing a placeholder for a few minutes, which `pendingDownloads`
         already retries on every sync until the file lands. Only the rows the
         cloud took: the bucket refuses a file no row names yet. */
      for (const b of accepted) await uploadMedia(uid, attemptedUploads, map.mediaKeys(b.local), uploaded, wanted, tooBig);
      for (const b of batch) if (!acceptedKeys.has(b.key)) for (const m of map.mediaKeys(b.local)) if (!uploaded.has(m.key) && !tooBig.has(m.key)) wanted.add(m.key);
    }

    await metaPut(SENT_KEY, pruneSent(sent, alive));
    await basePrune(alive);
    if (moved) { runQueued = true; tr(`${moved} row(s) still to send after the cloud moved under them: another pass follows`); }

    // ---- and only now, what failed on earlier passes ----
    if (wantedUploads.size) await uploadMedia(uid, attemptedUploads, [...wantedUploads].map(key => ({ key })), uploaded, wanted, tooBig);

    /* The cursor is now ONLY the legacy pull's (a cloud too old for rev
       cursors). Compare-and-set so a Full re-sync tapped mid-pass is not
       clobbered. What the push has sent is recorded per row, above. */
    /* Pruned like `sent`: it used to keep every blob key ever pushed, for the
       life of the device, and was read and rewritten whole every thirty
       seconds. Only what a live row still names is worth remembering. */
    const keepUploaded = [...uploaded].filter(k => liveBlobs.has(k));
    await metaPut('uploaded', { keys: keepUploaded });
    await withFromCloud(keys => { for (const k of [...keys]) if (uploaded.has(k) || !liveBlobs.has(k)) keys.delete(k); });
    for (const k of [...tooBig.keys()]) if (!liveBlobs.has(k)) tooBig.delete(k);
    await metaPut(TOO_BIG_KEY, Object.fromEntries(tooBig));
    if ((await getSyncCursor()) === cursor) await setSyncCursor(startedAt);
    // Retry queues persist regardless — an extra retry is harmless, a lost one isn't.
    const stillUp = new Set([...wanted].filter(k => !uploaded.has(k) && !tooBig.has(k)));
    await keySetPut('pendingUploads', stillUp);
    /* THE SWEEP. Every file a live record names that this device does not
       hold joins the queue; what no live record names leaves it. Asked of
       every record on every pass rather than of the rows this pass happened
       to pull, so a pass that failed half way, a file that arrived after its
       row, or a device that has never had it all come right on their own. */
    const missingHere = new Map<string, DownEntry>();
    for (const [k, e] of named) if (!(await hasBlob(k))) missingHere.set(k, e);
    await withQueue(q => {
      for (const [k, e] of missingHere) if (!q.has(k)) q.set(k, e);
      for (const k of [...q.keys()]) if (!liveBlobs.has(k)) q.delete(k);
      countDown(q);
    });

    await forgetGoneFootage();

    /* ONE RECORD OF A MACHINE (lib/machineMerge): a record another device made
       of a machine this line already holds is put away into the one kept, as
       soon as it arrives. Writes nothing when there is nothing to merge. */
    try { await oneRecordPerMachine(); } catch { /* tried again next pass */ }

    if (overwritten.length !== overwrittenBefore) await metaPut(OVERWRITTEN_KEY, { rows: overwritten.slice(-20) });
    const over = overwritten.slice(-20);
    unsent += (await listTombstones()).length;
    const big = [...tooBig].map(([key, bytes]) => ({ key, bytes }));
    tr(`pass done${firstError ? ` with "${firstError.slice(0, 60)}"` : ''}: ${unsent} unsent, ${stillUp.size} files waiting`);
    if (firstError) set({ state: 'error', error: firstError, lastSyncedAt: Date.now(), pendingUp: stillUp.size, refused, overwritten: over, unsent, tooBig: big });
    else set({ state: 'idle', lastSyncedAt: Date.now(), pendingUp: stillUp.size, refused, overwritten: over, unsent, tooBig: big });
    void drainDownloads(uid);
  } catch (e) {
    tr(`pass stopped: ${e instanceof NoConnection ? 'no connection' : e instanceof Error ? e.message.slice(0, 80) : 'failed'}`);
    /* Say what is waiting, whatever stopped the pass. */
    let unsent: number | undefined;
    try { unsent = await countUnsent(sentNow ?? await readSent()); } catch { /* the count is a courtesy */ }
    set({
      state: 'error',
      error: e instanceof NoConnection ? 'No connection to the cloud — it tries again by itself.' : e instanceof Error ? e.message : 'Sync failed',
      unsent,
    });
  } finally {
    running = false;
    if (runQueued) { runQueued = false; requestSync(400); }
  }
}

/* FOOTAGE TAKEN OFF A STUDY (lib/video/footage) — forgotten on this device,
   and taken out of the cloud. The cloud already lets nobody open it: the
   study no longer names it. Taking it out is tried once a device; only the
   device that sent it may (the bucket's delete rule is the sender's), so the
   others' tries take out nothing and the sender's, on its next pass, does. */
const GONE_KEY = 'footageRemoved';
async function forgetGoneFootage(): Promise<void> {
  const sb = supabase;
  if (!sb) return;
  const tried = await keySet(GONE_KEY);
  const still = new Set<string>();
  for (const local of await rawAll('studies')) {
    const keys = goneKeys(((local as { facts?: StudyFacts }).facts) ?? {});
    if (!keys.length) continue;
    const here: string[] = [];
    for (const k of keys) { still.add(k); if (await hasBlob(k)) here.push(k); }
    if (here.length) { await deleteBlobs(here); tr(`footage deleted from a study: ${here.length} file(s) forgotten here`); }
    const ask = keys.filter(k => !tried.has(k));
    if (!ask.length) continue;
    const { data, error } = await sb.storage.from(BUCKET).remove(ask);
    if (error) { tr(`footage deleted from a study: taking it out of the cloud failed (${error.message.slice(0, 60)}), tried again next pass`); continue; }
    tr(`footage deleted from a study: ${data?.length ?? 0} of ${ask.length} file(s) taken out of the cloud`);
    for (const k of ask) tried.add(k);
  }
  await keySetPut(GONE_KEY, new Set([...tried].filter(k => still.has(k))));
}

/** Debounced sync request — writes call this (via the db signal), realtime
 *  events call this, everything calls this. Bursts collapse into one pass. */
let debounceTimer: number | undefined;
/** Truthful backup state for one item: its row pushed AND its media in cloud
 *  storage. Drives the quiet "backed up ✓" on walks — a fact, never a guess.
 *  (A key with no local blob came FROM the cloud, so it counts as backed up.) */
export async function backedUp(kind: SyncKind, id: string, clock: number, keys: Array<string | undefined>): Promise<boolean> {
  if (!cloudConfigured) return false;
  // The row itself: read from the record of what was accepted, not from a clock
  // comparison — the same question the push asks, so the tick and the truth
  // cannot disagree.
  if ((await readSent())[sentKey(kind, id)] !== clock) return false;
  const uploaded = await keySet('uploaded');
  for (const k of keys) {
    if (k && !uploaded.has(k) && await hasBlob(k)) return false;
  }
  return true;
}

/* THE PHONE IS ABOUT TO SLEEP. A write made on the floor and then pocketed
   requests a sync 1.2 seconds later — and a backgrounded PWA has its timers
   frozen before that, so the row sat in IndexedDB until the app was next
   opened, while the laptop showed the old version. When the tab goes hidden,
   every request in the next few seconds fires almost at once instead: the
   field's own flush writes the row, the write signals a sync, and the sync
   goes before the freeze rather than after it. */
let hurryUntil = 0;
export function requestSync(delayMs = 1200): void {
  if (typeof window === 'undefined' || !cloudConfigured) return;
  window.clearTimeout(debounceTimer);
  const delay = Date.now() < hurryUntil ? Math.min(delayMs, 150) : delayMs;
  debounceTimer = window.setTimeout(() => { void syncNow(); }, delay);
}

/** Forget what's been synced and push/pull EVERYTHING again. For recovery — e.g.
 *  after the cloud tables were rebuilt. Waits out any in-flight sync (whose
 *  completion is CAS-guarded above, so it can't clobber the reset), then runs a
 *  genuine full pass. Upserts are idempotent — safe any time, just bandwidth. */
export async function fullResync(): Promise<void> {
  await setSyncCursor(0);
  await metaPut(REV_KEY, {});
  await metaPut(SENT_KEY, {});
  await metaPut('uploaded', { keys: [] });
  await metaPut('pendingUploads', { keys: [] });
  await metaPut('pendingDownloads', { keys: [] });
  await metaPut(TOO_BIG_KEY, {});      // the limit may have been raised: try them once more
  refusedMedia.clear();
  absent.clear(); absentSince.clear(); lastAsked.clear();
  await metaPut(ABSENT_KEY, { keys: [] });   // repair asks for every missing file afresh
  set({ state: 'syncing', error: undefined });
  // Let the in-flight pass finish — but never wait for ever. The flag is cleared
  // in that pass's finally, so this normally ends in well under a second; the
  // ceiling is here so that a pass which somehow never clears it costs a
  // duplicate sync rather than a full resync that never returns. Upserts are
  // idempotent, so overlapping is safe; hanging is not.
  const waitUntil = Date.now() + 10_000;
  // `running` is cleared by the in-flight pass's own finally block, which the
  // rule cannot see from here. The Date.now() ceiling above is what makes this
  // safe, not the flag.
  // eslint-disable-next-line no-unmodified-loop-condition
  while (running && Date.now() < waitUntil) await new Promise(r => setTimeout(r, 300));
  await syncNow();
}

/* ---------- lifecycle ---------- */
let started = false;
let timer: number | undefined;
export function startSync() {
  if (started || typeof window === 'undefined' || !cloudConfigured || !supabase) return;
  /* the work pane inside AI Mode syncs nothing of its own: the window around it does, told of every write it makes (lib/pane) */
  if (inPane()) return;
  started = true;

  // The mechanism: writes push themselves…
  onLocalWrite(() => requestSync());

  // …and other devices' pushes announce themselves. Any change to any synced
  // table → pull. Fires for our own echoes too; the debounce + no-change pass
  // make that cheap. If realtime is unavailable the interval below still covers.
  try {
    supabase
      .channel('faultline-db')
      .on('postgres_changes', { event: '*', schema: 'public' }, () => requestSync(600))
      .subscribe();
  } catch { /* realtime optional — fallbacks below */ }

  // Fallbacks, not the mechanism: focus/online/interval catch anything missed
  // while the tab was frozen or offline.
  const kick = () => { void syncNow(); };
  /* someone is back at the screen: files long missing are asked for once at once (askAgainNow) */
  const back = () => { askAgainNow(); kick(); };
  window.addEventListener('online', back);
  window.addEventListener('focus', back);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) { hurryUntil = Date.now() + 3000; requestSync(150); }
    else back();
  });
  timer = window.setInterval(kick, 30_000);
  kick();
}
export function stopSync() { if (timer) window.clearInterval(timer); }
