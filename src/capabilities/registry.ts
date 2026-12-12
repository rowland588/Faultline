import { actionOutcomes, linkActionOutcome } from './actionOutcomes';
/* THE CAPABILITIES, LISTED — what AI Mode's colleague may ask the app to do, and the one way a call is run: checked, allowed by the
 * person's access, a write only once confirmed, and any failure said in a sentence (never thrown). schemas.ts carries the same
 * names and kinds for the gateway; the test holds the two together. */
import { find, lineState, listProblems, overdueActions, projectState, storyState, toolRecords } from './reads';
import { listCalculators, runCalculator, saveCalculation } from './calculators';
import { openPage, parkFocus, recordObservation, remindMe, setFocus, startTimer } from './locals';
import { archiveLunaProject, restoreLunaProject } from './lunaProjectLifecycle';
import { composeProjectTools, projectKpi, saveProjectObservation, watchDashboard, watchProjectOee } from './projectWatch';
import { moveIntoWorkspace, startLunaProject } from './lunaWorkspace';
import { recall, rememberPreference } from './memory';
import { assignAction } from './assignAction';
import { addPhotoToProblem, raiseProblem, startProject, updateProblem } from './writes';
import { useTheWork } from './useTheWork';
import { MAKER_RATE } from './makerRate';
import { factoryMapCap, resolveCap } from './factory';
import { addToFactoryDraft, replaceMachine } from './factoryBuild';
import { adaptDraftCap, createSheet, draftState, fillDraftCap, makeRecord, resumeDocument, startDraft, toolCatalogue } from './build';
import { describeFaultline, linkToProject, planWork, resolveRecord, updateContext } from './understand';
import { methodKnowledge } from './methodKnowledge';
import { OPERATE } from './operate';
import { TASK } from './task';
import { JOB } from './job';
import { INTEL } from './intel/caps';
import { WORKBOOK } from './workbook';
import { LOOK } from './look';
import { FILL } from './fill';
import { WALK } from './walk';
import { DATA } from './data';
import { makeMedia } from './media';
import { PRODUCTION } from './production';
import { LOSS_ENGINE } from './lossEngine';
import { businessSummary } from './business';
import { DIG } from './dig';
import { readThePattern } from './readThePattern';
import { workOut } from './workout';
import { MANUALS } from './manuals';
import { DOCUMENTS } from './documents';
import { NOTEBOOK } from './notebook';
import { BUSINESS_KNOWLEDGE } from './businessKnowledge';
import { SCOPE } from './scope';
import { TEMPLATES } from './templates';
import { VISITS } from './visits';
import { BRAIN } from './brain';
import { CONNECTION } from './connection';
import { MAIL } from './mail';
import { PHOTO_DOCS } from './photoDocs';
import type { CapCall, CapCtx, CapResult, Capability } from './types';
import { readOutOfHand } from './hand';

export const CAPABILITIES: readonly Capability[] = [
  actionOutcomes, linkActionOutcome, find, lineState, listProblems, overdueActions, projectState, storyState, listCalculators, runCalculator, toolRecords, toolCatalogue, draftState,
  recall,
  setFocus, parkFocus, recordObservation, startTimer, remindMe, archiveLunaProject, restoreLunaProject, composeProjectTools, projectKpi, saveProjectObservation, watchDashboard, watchProjectOee, moveIntoWorkspace, startLunaProject, openPage, startDraft, resumeDocument, fillDraftCap, adaptDraftCap, createSheet,
  assignAction, raiseProblem, updateProblem, startProject, useTheWork, ...MAKER_RATE, saveCalculation, addPhotoToProblem, rememberPreference, makeRecord,
  /* the factory knowledge (docs/FACTORY-KNOWLEDGE.md F2) */
  factoryMapCap, resolveCap,
  /* onboarding a factory and keeping it current (F3–F5) */
  addToFactoryDraft, replaceMachine,
  /* understanding the app, the person's aim and where the work belongs (9 November, docs/AI-CONTEXT.md) */
  describeFaultline, planWork, resolveRecord, updateContext, linkToProject, methodKnowledge,
  /* operating the application through the tool connectors (10 November, docs/AI-OPERATING.md) */
  ...OPERATE,
  ...TASK,
  /* a job taken and finished: her own plan of a piece of work, kept up as she does it (21 November, docs/LUNA-AGENT.md) */
  ...JOB,
  ...INTEL,
  ...WORKBOOK,
  /* the first look read the way the person says, and laid out as a pack (13 November, docs/WORKBOOKS.md) */
  ...LOOK,
  /* the Fill part for every tool a draft does not cover (10 November, docs/AI-OPERATING.md §2) */
  ...FILL,
  /* the factory walk: where the person is, the photos taken on it, filed by confirmed links (10 November, docs/FACTORY-WALK.md) */
  ...WALK,
  /* every source asked one way; results, charts and reports built in the conversation (10 November, docs/CONVERSATIONAL-DATA.md) */
  ...DATA,
  /* a film or an animation, saved in Artifacts — a lesson, the calculated example, or the chart in front of her */
  makeMedia,
  /* what Luna can do with a connected file (23 November, docs/LUNA-ABILITIES.md P1) */
  ...CONNECTION,
  /* business-wide figures worked out in the database as the person, the device's own offline (11 November, docs/ORGANISATION.md O4b) */
  businessSummary,
  /* the analyst's moves: what changed and where, two results side by side, arithmetic through Faultline (docs/LUNA-NEXT.md) */
  ...DIG, readThePattern, workOut,
  /* a machine's documents: what its manual says, and the PM list the OEM stipulates (13 November, docs/ASSET-DOCUMENTS.md) */
  ...MANUALS,
  /* a PDF or Word file's first look: classified and extracted in code (27 November, Intelligent Document Processing) */
  ...DOCUMENTS,
  /* what a client's words mean, confirmed by the person (docs/LUNA-NEXT.md L3) */
  ...NOTEBOOK,
  /* what the person confirmed of a customer — where, what it is, products, process (5 December 2026) */
  ...BUSINESS_KNOWLEDGE,
  /* working within an agreed investigation — capture without a card inside it (docs/LUNA-WORKSPACE.md W3) */
  ...SCOPE,
  /* my templates — the consultant's own starting points, at any customer (docs/CONSULTANT-WORKSPACE.md C5) */
  ...TEMPLATES,
  /* the customer and the visit in hand (11 November, docs/CONSULTANT-WORKSPACE.md C6) */
  ...VISITS,
  /* the business's own production data, from its systems through a data connection (11 November, docs/DATA-CONNECTIONS.md) */
  ...PRODUCTION,
  /* Loss Engine v3 shift attach pipeline (27 November) */
  ...LOSS_ENGINE,
  /* send this email (24 November, docs/LUNA-MAIL.md) — confirm card, Graph Mail.Send */
  ...MAIL,
  /* a photographed board, confirmed, then a document built from that reading */
  ...PHOTO_DOCS,
  /* the homework done before the question — each line's findings kept, with how sure and what they rest on (12 November, docs/LUNAR-BRAIN.md B1) */
  ...BRAIN,
];

export const capabilityByName = (name: string): Capability | undefined => CAPABILITIES.find(c => c.name === name);

/** Check, allow, confirm, run — the only door a call goes through. */
export async function runCall(ctx: CapCtx, call: CapCall, opts: { confirmed: boolean }): Promise<CapResult> {
  const cap = capabilityByName(call.name);
  if (!cap) return { ok: false, why: `Faultline has no capability called “${call.name}”.` };
  try {
    const v = cap.validate(call.input);
    if (!v.ok) return { ok: false, why: v.why };
    const a = await cap.allowed(ctx, v.input);
    if (!a.ok) return { ok: false, why: a.why };
    if (cap.kind === 'write' && !opts.confirmed) return { ok: false, why: `“${cap.title}” changes the records, so it waits for you to say yes.` };
    const request = { ...ctx, callId: call.id };
    if (cap.kind === 'read') { const no = await readOutOfHand(v.input, request); if (no) return { ok: false, why: no }; }
    return await cap.run(request, v.input);
  } catch (e) {
    console.error('capability failed', call.name, e);
    return { ok: false, why: `“${cap.title}” could not be done just now — nothing was changed by it.` };
  }
}

/** What a write will do, said before it runs — or why it cannot run, with no card to say yes to. */
export async function previewCall(ctx: CapCtx, call: CapCall): Promise<{ ok: true; title: string; says: string } | { ok: false; why: string }> {
  const cap = capabilityByName(call.name);
  if (!cap) return { ok: false, why: `Faultline has no capability called “${call.name}”.` };
  try {
    const v = cap.validate(call.input);
    if (!v.ok) return { ok: false, why: v.why };
    const a = await cap.allowed(ctx, v.input);
    if (!a.ok) return { ok: false, why: a.why };
    const preview = cap.preview ? await cap.preview({ ...ctx, callId: call.id }, v.input) : cap.title;
    return typeof preview === 'string' ? { ok: true, title: cap.title, says: preview } : { ok: false, why: preview.why };
  } catch (e) {
    console.error('capability preview failed', call.name, e);
    return { ok: false, why: `“${cap.title}” could not be looked at just now.` };
  }
}
