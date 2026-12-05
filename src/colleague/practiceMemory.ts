// Only catalogue IDs cross customer boundaries. Comments and site evidence stay in the chat.
import { methodById } from '../catalogue/methodIndex';
import type { ColleagueTurn } from './conversation';

const topics = {
  flow: /\b(bottleneck|constraint|throughput|capacity|queues?)\b/i,
  changeover: /\b(changeovers?|setups?|smed)\b/i,
  quality: /\b(defects?|rejects?|variation|quality)\b/i,
  availability: /\b(downtime|breakdowns?|availability)\b/i,
  workplace: /\b(5s|workstation|workplace organisation)\b/i,
  trials: /\b(trials?|new pack|new product|experiment)\b/i,
};

type MethodStore = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;
const feedback = /^(?:luna[, ]+)?(?:yes[, ]+)?(?:that|this|the) (?:(?:method|approach) )?(worked|helped|did(?:n't| not) work|was unhelpful)(?: for us)?[.!]?$/i;
const key = (user: string, topic: string) => 'luna.practice.v1.' + user + '.' + topic;

function methodForRequest(request: string, reply: ColleagueTurn) {
  const matching = Object.entries(topics).filter(([, pattern]) => pattern.test(request));
  if (matching.length !== 1 || reply.kind !== 'reply' || reply.answering || reply.struck) return;
  const methods = new Set<string>();
  for (const step of reply.used ?? []) {
    if (step.name !== 'method_knowledge' || step.status !== 'done') continue;
    const id = /\(([a-z]+\.[a-z0-9-]+)\) —/.exec(step.says)?.[1];
    if (id && methodById(id)) methods.add(id);
  }
  if (methods.size === 1) return { topic: matching[0][0], id: [...methods][0] };
}

// A saved deliverable demonstrates use. It does not establish effectiveness.
export function observeMethodUse(user: string | undefined, request: string, reply: ColleagueTurn, store?: MethodStore) {
  if (!user || !reply.used?.some(step => step.status === 'done' && ['build_report', 'patch_report'].includes(step.name) && step.refs.some(ref => ref.kind === 'convreport'))) return;
  const method = methodForRequest(request, reply);
  if (!method) return;
  try {
    (store ?? localStorage).setItem(key(user, method.topic) + '.used', method.id);
  } catch { /* An unavailable store cannot block the work. */ }
}

export function learnFromMethodFeedback(user: string | undefined, words: string, previous: readonly ColleagueTurn[], store?: MethodStore) {
  const result = feedback.exec(words.trim().replace(/’/g, "'"));
  if (!user || !result) return;
  const turns = previous.filter(t => !t.struck);
  const reply = turns[turns.length - 1];
  const question = turns[turns.length - 2];
  if (!reply || !question || !['typed','said'].includes(question.kind)) return;
  const method = methodForRequest(question.text ?? question.heard ?? '', reply);
  if (!method) return;
  const { topic, id } = method;
  try {
    const memory = store ?? localStorage;
    const storageKey = key(user, topic);
    if (/worked|helped/i.test(result[1])) memory.setItem(storageKey, id);
    else memory.setItem(storageKey, '-' + id);
  } catch { /* Storage can be unavailable on a shared or private browser. */ }
}

export function practiceHint(user: string | undefined, request: string, store?: MethodStore) {
  if (!user) return '';
  const ids = new Set<string>();
  const used = new Set<string>();
  try {
    for (const [topic, pattern] of Object.entries(topics)) {
      if (!pattern.test(request)) continue;
      const memory = store ?? localStorage;
      const storageKey = key(user, topic);
      const rating = memory.getItem(storageKey) ?? '';
      const preferred = methodById(rating);
      const applied = methodById(memory.getItem(storageKey + '.used') ?? '');
      if (preferred) ids.add(preferred.id);
      else if (applied && rating !== '-' + applied.id) used.add(applied.id);
    }
  } catch { return ''; }
  if (!ids.size && !used.size) return '';
  return [ids.size && 'Previously marked helpful: ' + [...ids].join(', '),
    used.size && 'Previously used in a saved deliverable; effectiveness unverified: ' + [...used].join(', '),
    'Check applicability against current evidence. This is personal method history, never evidence about this customer.'].filter(Boolean).join('. ');

}
