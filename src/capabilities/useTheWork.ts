/* ONE CARD FOR THE PIECE OF WORK (6 December 2026). She proposes the project, the line, the method, and each value.
 * The check in colleague/world accepts a value only when the words are already held. Yes does the whole piece:
 * start the project when it is not already there, open each record, fill the agreed fields, leave the rest empty.
 * Takt, the bottleneck and the cost a pack are quoted from Line capacity afterwards. Nothing is deleted. */
import { getProject, getStudy, getWorkspace, listWorkspaces, patchStudy, putStandard } from '../db';
import { uid } from '../lib/ids';
import { methodByKey, METHODS, type MethodKey } from '../lib/methods';
import type { Workspace } from '../types';
import { analyse, labourInputs, type Station } from '../tools/linebalance/capacity';
import { labourSays } from '../tools/linebalance/capacityPaper';
import { cardOf, judgeFills, wordsHeld, type Held, type KeptFill, type ProposedFill } from '../colleague/world';
import { factsOfConversation, turnsOfConversation } from '../colleague/conversation';
import { folderIdOf, isLunaFolder, type LunaFolderFacts } from '../colleague/lunaFolder';
import { mayEdit, mayStartProjects } from './access';
import { fillDraftCap, startDraft } from './build';
import { sourcesForChat } from './data';
import { answerMethod, standardFor } from './fill';
import { startLunaProject } from './lunaWorkspace';
import type { CapCtx, CapResult, Capability } from './types';
import { alikeProjects } from './understand';
import { startProject } from './writes';

interface PieceIn {
  name: string;
  method: MethodKey;
  lineId?: string;
  line?: string;
  product?: string;
  fills: ProposedFill[];
}

const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
const text = (v: unknown, max: number): string => (typeof v === 'string' ? v.trim().slice(0, max) : '');

async function lineOf(input: { lineId?: string; line?: string }): Promise<{ ok: true; line: Workspace } | { ok: false; why: string }> {
  if (input.lineId) {
    const w = await getWorkspace(input.lineId);
    if (!w || w.archived) return { ok: false, why: 'There is no line with that id. Ask once which line.' };
    return { ok: true, line: w };
  }
  const name = input.line?.trim() ?? '';
  if (!name) return { ok: false, why: 'The line was not named. Ask once which line.' };
  const hit = (await listWorkspaces()).filter(w => !w.archived && w.name.trim().toLowerCase() === name.toLowerCase());
  if (hit.length === 1) return { ok: true, line: hit[0] };
  if (!hit.length) return { ok: false, why: `There is no line called “${name}”. Ask once which line.` };
  return { ok: false, why: `More than one line is called “${name}”. Ask once which.` };
}

async function heldOf(ctx: CapCtx): Promise<Held> {
  const note: string[] = [];
  let quoted = '';
  if (ctx.conversationId) {
    const s = await getStudy(ctx.conversationId);
    if (s) {
      const f = factsOfConversation(s);
      for (const t of turnsOfConversation(f)) {
        if (t.struck) continue;
        const words = (t.text || t.heard || t.transcript || '').trim();
        if (!words) continue;
        quoted += `${words}\n`;
        if (t.kind !== 'reply') note.push(words);
      }
      for (const thread of f.threads ?? []) for (const n of thread.notes) if (n.text?.trim()) note.push(n.text.trim());
    }
  }
  const files: { name: string; text: string }[] = [];
  if (ctx.conversationId) {
    const visible = await sourcesForChat({ ...ctx, conversationId: ctx.conversationId }).catch(() => []);
    for (const s of visible) {
      const name = s.facts.name || s.facts.fileName;
      const body = [s.facts.name, s.facts.fileName, s.facts.description ?? '', ...(s.facts.sheets ?? []).flatMap(sh => [sh.name, ...sh.columns.map(c => c.name)])].join('\n');
      files.push({ name, text: body });
    }
  }
  return { note: note.join('\n'), files, quoted };
}

/** The product is named in the note or a file the app holds. A colleague reply cannot smuggle it. */
function productHeld(product: string, held: Held): boolean {
  if (wordsHeld(held.note, product)) return true;
  return held.files.some(f => wordsHeld(f.text, product));
}

async function openProject(ctx: CapCtx, input: PieceIn, lineId: string, clientName: string | undefined, withCapacity: boolean): Promise<{ ok: true; id: string; started: boolean } | { ok: false; why: string }> {
  const had = await existingProject(input.name, lineId, ctx);
  if (had) {
    if (ctx.conversationId) {
      const chat = await getStudy(ctx.conversationId);
      const folderId = chat ? folderIdOf(chat) : undefined;
      const folder = folderId ? await getStudy(folderId) : undefined;
      if (folder && isLunaFolder(folder) && !(folder.facts as LunaFolderFacts).faultlineProjectId) {
        await patchStudy(folder.id, cur => ({ facts: { ...cur.facts, faultlineProjectId: had.id } }));
      }
    }
    return { ok: true, id: had.id, started: false };
  }
  let link = false;
  if (ctx.conversationId) {
    const chat = await getStudy(ctx.conversationId);
    if (chat && !folderIdOf(chat)) {
      const moved = await startLunaProject.run(ctx, { name: input.name, ...(clientName ? { customer: clientName } : {}) });
      link = moved.ok && !!(moved.data as { folderId?: string } | undefined)?.folderId;
    } else if (chat && folderIdOf(chat)) link = true;
  }
  const made = await startProject.run(ctx, { name: input.name, method: input.method, lineIds: [lineId], ...(link ? { linkToLuna: true } : {}), ...(withCapacity ? { toolIds: ['FC-034'] } : {}) });
  if (!made.ok) return made;
  const id = String((made.data as { id?: string } | undefined)?.id ?? '');
  if (!id) return { ok: false, why: 'The project was not started.' };
  return { ok: true, id, started: true };
}

async function existingProject(name: string, lineId: string, ctx: CapCtx): Promise<{ id: string; name: string } | undefined> {
  const twin = (await alikeProjects(name, [lineId])).find(p => p.name.trim().toLowerCase() === name.trim().toLowerCase());
  if (twin) return { id: twin.id, name: twin.name };
  if (!ctx.conversationId) return undefined;
  const chat = await getStudy(ctx.conversationId);
  const folderId = chat ? folderIdOf(chat) : undefined;
  const folder = folderId ? await getStudy(folderId) : undefined;
  const id = folder && isLunaFolder(folder) ? (folder.facts as LunaFolderFacts).faultlineProjectId : undefined;
  if (!id) return undefined;
  const p = await getProject(id);
  return p && !p.deletedAt ? { id: p.id, name: p.name } : undefined;
}

export const useTheWork: Capability = {
  name: 'use_the_work', title: 'Use the work', kind: 'write',
  validate: raw => {
    if (!isObj(raw)) return { ok: false, why: 'The request is not an object.' };
    const name = text(raw.name, 120);
    const method = METHODS.find(m => m.key === raw.method)?.key;
    if (!name) return { ok: false, why: 'The project needs a name.' };
    if (!method) return { ok: false, why: 'The method is one of the methods the app has.' };
    const lineId = text(raw.lineId, 80);
    const line = text(raw.line, 80);
    if (!lineId && !line) return { ok: false, why: 'The line was not named. Ask once which line.' };
    const product = text(raw.product, 120);
    const fills: ProposedFill[] = [];
    if (raw.fills !== undefined && !Array.isArray(raw.fills)) return { ok: false, why: 'The values are a list.' };
    for (const row of Array.isArray(raw.fills) ? raw.fills.slice(0, 30) : []) {
      if (!isObj(row)) return { ok: false, why: 'Each value says where it goes, the field, and the words it came from.' };
      fills.push({
        instrument: text(row.instrument, 20),
        field: text(row.field, 120),
        value: text(row.value, 500),
        how: text(row.how, 20),
        said: text(row.said, 500),
        source: text(row.source, 20),
        sourceName: text(row.sourceName, 160),
      });
    }
    return { ok: true, input: { name, method, ...(lineId ? { lineId } : {}), ...(line ? { line } : {}), ...(product ? { product } : {}), fills } };
  },
  allowed: async (ctx, input: PieceIn) => {
    const line = await lineOf(input);
    if (!line.ok) return line;
    const had = await existingProject(input.name, line.line.id, ctx);
    return had ? mayEdit(ctx, had.id) : mayStartProjects(ctx);
  },
  async preview(ctx, input: PieceIn) {
    const line = await lineOf(input);
    if (!line.ok) return line.why;
    const held = await heldOf(ctx);
    const judged = judgeFills(input.fills, held, input.method);
    const product = input.product && productHeld(input.product, held) ? input.product : undefined;
    const dropped = input.product && !product ? [{ field: 'product', why: 'The product was not in the note or a file.' }] : [];
    const capacity = judged.accepted.some(r => r.instrument === 'capacity');
    const accepted = capacity && !product ? judged.accepted.filter(r => r.instrument !== 'capacity') : judged.accepted;
    const refused = [...judged.refused, ...dropped, ...(capacity && !product ? [{ field: 'Line capacity', why: 'Say which product. It has to be in what she holds.' }] : [])];
    const had = await existingProject(input.name, line.line.id, ctx);
    const method = methodByKey(input.method)?.name ?? input.method;
    return cardOf({ name: had?.name ?? input.name, method, line: line.line.name, ...(product ? { product } : {}), existing: !!had, accepted, refused });
  },
  async run(ctx, input: PieceIn): Promise<CapResult> {
    const line = await lineOf(input);
    if (!line.ok) return { ok: false, why: line.why };
    const held = await heldOf(ctx);
    const judged = judgeFills(input.fills, held, input.method);
    const product = input.product && productHeld(input.product, held) ? input.product : undefined;
    const capacity = judged.accepted.filter((r): r is Extract<KeptFill, { instrument: 'capacity' }> => r.instrument === 'capacity');
    const accepted = capacity.length && !product ? judged.accepted.filter(r => r.instrument !== 'capacity') : judged.accepted;
    const opened = await openProject(ctx, input, line.line.id, line.line.clientName, capacity.length > 0 && !!product);
    if (!opened.ok) return opened;
    const projectId = opened.id;
    const started = opened.started;
    const wrote: string[] = [];
    const empty: string[] = [];
    let toolSentence = '';
    const stationsIn = accepted.filter((r): r is Extract<KeptFill, { instrument: 'capacity' }> => r.instrument === 'capacity');
    if (stationsIn.length && product) {
      const std = await standardFor(line.line.id, projectId, product, ctx.now, true);
      const cap = std.capacity ?? { stations: [] };
      let stations = [...cap.stations];
      for (const row of stationsIn) {
        const k = stations.findIndex(s => s.name.trim().toLowerCase() === row.name.toLowerCase());
        const prior = k >= 0 ? stations[k] : undefined;
        const next: Station = prior
          ? { ...prior, name: row.name, kind: row.kind, unit: row.unit || prior.unit || 'units', note: row.said.slice(0, 300) }
          : { id: uid(), name: row.name, kind: row.kind, unit: row.unit || 'units', contains: 1, note: row.said.slice(0, 300) };
        if (row.empty) {
          if (!prior) { delete next.rate; delete next.ratePer; delete next.source; }
        } else if (row.rate != null && row.ratePer) {
          next.rate = row.rate;
          next.ratePer = row.ratePer;
          next.source = row.source;
        }
        if (k >= 0) stations[k] = next;
        else stations = [...stations, next];
        if (row.empty || row.rate == null) empty.push(row.name);
        else wrote.push(`${row.name} ${row.rate} a ${row.ratePer === 'hour' ? 'hour' : row.ratePer === 'sec' ? 'second' : 'minute'}, ${row.source}`);
      }
      const capacityRow = { ...cap, stations };
      await putStandard({ ...std, projectId, capacity: capacityRow, updatedAt: ctx.now });
      const result = analyse(capacityRow);
      toolSentence = result.sentence;
      const labour = labourSays(result, labourInputs(capacityRow, undefined, line.line));
      if (labour) toolSentence = `${toolSentence} ${labour}`;
      else toolSentence = `${toolSentence} Cost a pack stays empty until the people and the wage are known.`;
    }
    const methodRows = accepted.filter((r): r is Extract<KeptFill, { instrument: 'method' }> => r.instrument === 'method');
    if (methodRows.length) {
      const answered = await answerMethod.run(ctx, { projectId, answers: methodRows.map(r => ({ field: r.field, text: r.text })) });
      if (answered.ok) wrote.push(...methodRows.map(r => r.label));
      else empty.push(answered.why);
    }
    const charterRows = accepted.filter((r): r is Extract<KeptFill, { instrument: 'charter' }> => r.instrument === 'charter');
    if (charterRows.length) {
      const draft = await startDraft.run(ctx, { kind: 'doc', key: 'charter', projectId, lineId: line.line.id, title: `${input.name} charter` });
      const draftId = draft.ok ? (draft.data as { draftId?: string } | undefined)?.draftId : undefined;
      if (!draft.ok || !draftId) empty.push(draft.ok ? 'The charter did not open.' : draft.why);
      else {
        const filled = await fillDraftCap.run(ctx, { draftId, values: charterRows.map(r => ({ field: r.field, value: r.value, how: r.how, said: r.said })) });
        if (filled.ok) wrote.push(`charter ${charterRows.map(r => r.field).join(', ')}`);
        else empty.push(filled.why);
      }
    }
    const method = methodByKey(input.method)?.name ?? input.method;
    const head = started ? `Started “${input.name}”, a ${method} project on ${line.line.name}.` : `“${input.name}” on ${line.line.name} — the project already there. Nothing new was started.`;
    const says = [
      head,
      wrote.length ? `Filled: ${wrote.join('; ')}.` : 'Nothing was filled.',
      empty.length ? `Left empty: ${empty.join('; ')}.` : '',
      toolSentence,
    ].filter(Boolean).join(' ');
    const project = await getProject(projectId);
    const ref = { kind: 'project' as const, id: projectId, label: project?.name ?? input.name, href: `/project/${projectId}` };
    return { ok: true, says, data: { id: projectId, started, filled: wrote, empty }, refs: [ref], show: ref };
  },
};
