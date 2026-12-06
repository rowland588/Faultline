/* THE BUSINESS LUNA KEEPS (5 December 2026). A new customer is more than a name. On a card she keeps where it is, what it is,
 * what it makes, and the process in the order the person said it. She is told it on the next turn. She does not invent a step,
 * and she does not turn a step into a line or a place. */
import { getStudy, listAllStudies, listWorkspaces, patchStudy } from '../db';
import { getWorkspace } from '../db/workspaces';
import { uid } from '../lib/ids';
import { activeClientNow } from '../lib/activeClient';
import { anchorFor, customerKey, customersOf, type Customer } from '../lib/customers';
import { storyOfClient } from '../lib/storyPick';
import { visitInHand, visitsOf, storedVisit } from '../lib/visits';
import { applyBusiness, businessOf, businessSaid, type BusinessKeep, type BusinessKnowledge } from '../lib/businessKnowledge';
import { currentThread, factsOfConversation } from '../colleague/conversation';
import { anyone } from './access';
import { checkObject } from './check';
import type { CapCtx, CapResult, Capability } from './types';
import type { ToolStudy } from '../lib/study';

const FIELDS = {
  client: { kind: 'string' as const, label: 'the customer', max: 80 },
  where: { kind: 'string' as const, label: 'where it is, in their words', max: 80 },
  what: { kind: 'string' as const, label: 'what the business is, in their words', max: 300 },
  products: { kind: 'strings' as const, label: 'the products they named', max: 12 },
  steps: { kind: 'strings' as const, label: 'the process steps they said, in order', max: 24 },
  product: { kind: 'string' as const, label: 'the product these steps belong to, when they named it', max: 80 },
  replaceProcess: { kind: 'bool' as const, label: 'the process they just said replaces the one kept' },
};

async function customerIn(ctx: CapCtx, input: { client?: string; lineId?: string }): Promise<{ ok: true; customer: Customer; story?: ToolStudy; hand: string } | { ok: false; why: string }> {
  const [lines, studies] = await Promise.all([listWorkspaces(), listAllStudies()]);
  const all = customersOf(lines, studies).filter(c => !c.archived);
  const hand = (await activeClientNow()).client;
  const visit = visitInHand(visitsOf(studies), storedVisit());
  const named = input.client?.trim() ?? '';
  const lineWorkspace = !named && input.lineId ? await getWorkspace(input.lineId) : undefined;
  if (!named && input.lineId && !lineWorkspace) return { ok: false, why: 'There is no line with that id.' };
  const lineName = lineWorkspace?.clientName?.trim() ?? '';
  const threadStudy = !named && !lineName && ctx.conversationId ? await getStudy(ctx.conversationId) : undefined;
  const threadLine = threadStudy ? currentThread(factsOfConversation(threadStudy).threads ?? [])?.scope.lineId : undefined;
  const threadWorkspace = threadLine ? await getWorkspace(threadLine) : undefined;
  const name = named || lineName || threadWorkspace?.clientName?.trim() || visit?.client || hand;
  if (!name) return { ok: false, why: 'No customer is in hand. Start the visit with their name first.' };
  const customer = all.find(c => customerKey(c.name) === customerKey(name));
  if (!customer) {
    const gone = customersOf(lines, studies).find(c => c.archived && customerKey(c.name) === customerKey(name));
    if (gone) return { ok: false, why: `${gone.name} is archived. Nothing of it is kept until it is continued.` };
    return { ok: false, why: `There is no customer called “${name}”. Start the visit with their name first.` };
  }
  if (hand && customerKey(hand) !== customerKey(customer.name)) return { ok: false, why: `${customer.name} is not the customer in hand (${hand}). Switch to ${customer.name} before keeping anything of it.` };
  return { ok: true, customer, story: storyOfClient(studies, customer.name), hand };
}

function keptOn(story: ToolStudy | undefined): BusinessKnowledge | undefined {
  return businessOf(story);
}

export const keepBusiness: Capability = {
  name: 'keep_business', title: 'Keep the business', kind: 'write',
  validate: raw => {
    const c = checkObject(raw, FIELDS);
    if (!c.ok) return c;
    const i = c.input as BusinessKeep & { client?: string };
    if (!i.where && !i.what && !(i.products ?? []).length && !(i.steps ?? []).length) return { ok: false, why: 'Say what they told you — where it is, what the business is, what it makes, or a step of how it is made.' };
    return c;
  },
  allowed: anyone,
  async preview(ctx, input: BusinessKeep & { client?: string }) {
    const c = await customerIn(ctx, input);
    if (!c.ok) return `${c.why} Nothing will be kept.`;
    const next = applyBusiness(keptOn(c.story), input, ctx.now, () => 'new');
    if (!next.changes.length) return `${c.customer.name} already has those words. Nothing will change.`;
    return `Keep for ${c.customer.name}, only what they confirm: ${next.changes.join('; ')}. A step they did not confirm is not added. The earlier wording stays.`;
  },
  async run(ctx, input: BusinessKeep & { client?: string }): Promise<CapResult> {
    const c = await customerIn(ctx, input);
    if (!c.ok) return c;
    const story = c.story ?? await getStudy(await anchorFor(c.customer.name, c.customer.site));
    if (!story) return { ok: false, why: `Could not keep this on ${c.customer.name}’s story.` };
    const next = applyBusiness(keptOn(story), input, ctx.now, uid);
    if (!next.changes.length) return { ok: true, says: `${c.customer.name} already has those words.`, refs: [], data: { client: c.customer.name, storyId: story.id } };
    await patchStudy(story.id, cur => ({ facts: { ...cur.facts, business: next.knowledge } }));
    return { ok: true, says: `Kept for ${c.customer.name}: ${next.changes.join('; ')}.`, refs: [], data: { client: c.customer.name, storyId: story.id } };
  },
};

export const readBusiness: Capability = {
  name: 'business_knowledge', title: 'What the business is', kind: 'read',
  validate: raw => checkObject(raw ?? {}, { client: FIELDS.client, lineId: { kind: 'string', label: 'a line of the customer', max: 80 } }),
  allowed: anyone,
  async run(ctx, input: { client?: string; lineId?: string }): Promise<CapResult> {
    const c = await customerIn(ctx, input);
    /* a read with nobody named is an answer, as the notebook's is — a client may read it; a named other customer is still refused */
    if (!c.ok) {
      if (!input.client?.trim() && !input.lineId && c.why.startsWith('No customer is in hand')) return { ok: true, says: c.why, refs: [], data: { client: '', lines: 0 } };
      return c;
    }
    const ask = c.customer.lines === 0;
    const says = businessSaid(c.customer.name, keptOn(c.story), { site: c.customer.site, ask }) || `Nothing is kept yet of how ${c.customer.name} works.`;
    return { ok: true, says, refs: [], data: { client: c.customer.name, lines: c.customer.lines } };
  },
};

/** What the next turn is told. A customer with lines and nothing kept is left quiet, so an old factory is not asked what it makes. */
export async function businessFocus(client: string, visitHere: boolean): Promise<string> {
  if (!client.trim()) return '';
  const [lines, studies] = await Promise.all([listWorkspaces(), listAllStudies()]);
  const customer = customersOf(lines, studies).find(c => !c.archived && customerKey(c.name) === customerKey(client));
  if (!customer) return '';
  const story = storyOfClient(studies, customer.name);
  const ask = visitHere && customer.lines === 0;
  return businessSaid(customer.name, businessOf(story), { site: customer.site, ask });
}

export const BUSINESS_KNOWLEDGE: readonly Capability[] = [keepBusiness, readBusiness];
