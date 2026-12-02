/* One in-flight explainer. The estimate is logged before the generation POST.
 * grok-imagine-video-1.5-lite, 6s, 480p: published price 0.02 USD a second → 0.12 USD.
 * No retry of the generation. The key is read here, never returned. */
const MODEL = 'grok-imagine-video-1.5-lite';
const SECONDS = 6;
const RESOLUTION = '480p';
export const ESTIMATE_USD = 0.12;

let job = null;

export function estimateLine() {
  return `explainer estimate before submit: ${MODEL} ${SECONDS}s ${RESOLUTION} about $${ESTIMATE_USD.toFixed(2)} — one clip, not sent yet`;
}

async function readJson(res) {
  const text = await res.text();
  try { return JSON.parse(text); } catch { return { raw: text }; }
}

export function filmStatus(id) {
  if (!job || job.id !== id) return { status: 'failed', why: 'That film is not the one in progress.' };
  return {
    status: job.status,
    ...(job.why ? { why: job.why } : {}),
    ...(job.b64 ? { b64: job.b64 } : {}),
    cost: job.cost ?? null,
  };
}

export async function beginFilm(prompt, env = process.env) {
  if (job && job.status !== 'done' && job.status !== 'failed') return { ok: false, why: 'A film is already being made.' };
  const key = env.XAI_API_KEY;
  if (!key) return { ok: false, why: 'No film key on this server. I have not sent it.' };
  const text = String(prompt || '').trim().slice(0, 4000);
  if (text.length < 20) return { ok: false, why: 'The film needs the worked figures. I have not sent it.' };
  console.log(estimateLine());
  const res = await fetch('https://api.x.ai/v1/videos/generations', {
    method: 'POST',
    headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      model: MODEL,
      prompt: text,
      duration: SECONDS,
      resolution: RESOLUTION,
      aspect_ratio: '16:9',
      generate_audio: true,
    }),
  });
  const body = await readJson(res);
  if (!res.ok || !body.request_id) {
    job = { id: 'none', status: 'failed', why: `The film was refused (${res.status}). I have not sent another.`, cost: body.cost ?? body.usage ?? null, b64: null };
    return { ok: false, why: job.why };
  }
  job = { id: body.request_id, status: 'pending', why: '', cost: body.cost ?? null, b64: null };
  watch(job.id, key);
  return { ok: true, id: job.id, estimateUsd: ESTIMATE_USD };
}

async function watch(id, key) {
  const current = () => job && job.id === id ? job : null;
  for (let i = 0; i < 36; i++) {
    await new Promise(r => setTimeout(r, 5000));
    const mine = current();
    if (!mine || mine.status === 'done' || mine.status === 'failed') return;
    let res;
    try {
      res = await fetch(`https://api.x.ai/v1/videos/${id}`, { headers: { Authorization: `Bearer ${key}` } });
    } catch {
      continue;
    }
    const body = await readJson(res);
    if (!current()) return;
    if (body.cost != null || body.usage != null) job.cost = body.cost ?? body.usage;
    const status = body.status;
    if (status === 'done' && body.video?.url) {
      const file = await fetch(body.video.url);
      if (!file.ok) { job.status = 'failed'; job.why = 'The film finished but the file could not be saved. I have not sent another.'; return; }
      const bytes = Buffer.from(await file.arrayBuffer());
      job.b64 = bytes.toString('base64');
      job.bytes = bytes.length;
      job.status = 'done';
      console.log(`explainer film done id=${id} bytes=${bytes.length} cost=${JSON.stringify(job.cost)}`);
      return;
    }
    if (status === 'failed' || status === 'expired') {
      job.status = 'failed';
      job.why = `The film ${status}. I have not sent another.`;
      console.log(`explainer film ${status} id=${id} cost=${JSON.stringify(job.cost)}`);
      return;
    }
    job.status = 'pending';
  }
  if (current() && job.status === 'pending') {
    job.status = 'failed';
    job.why = 'The film did not finish in time. I have not sent another.';
  }
}
