import type { ColleagueTurn } from './conversation';
import { writingRequest } from './knowledgeDocuments';
import { normalise, spokenAnswer } from './floor';

// Match the whole opening. A following task, line walk or question must still reach its handler.
export function meetingOpener(words: string) {
  if (/^(?:hello|hi|hey|good (?:morning|afternoon|evening))(?: luna)? (?:are you )?ready to get (?:started|going)$/.test(normalise(words))) return true;
  return /^(?:(?:hello|hi|hey|good (?:morning|evening|afternoon))(?: luna)? )?(?:ive got|i have|weve got|we have) (?:some|a few|a couple of) things (?:i |we )?(?:want to |to |would like to )?(?:walk|run|talk|go|work) through(?: with you)?(?: (?:tonight|today|this (?:morning|evening|afternoon)))?(?: (?:lets get )?(?:lets get (?:going|started)|lets start))?$/.test(
    normalise(words),
  );
}

// A location on a blank document is a label, even when there is no matching equipment record.
export function documentPlace(words: string) {
  const input = words.trim().replace(/[’]/g, "'").replace(/\s+/g, ' ');
  const match =
    /^(?:(?:luna|okay|ok|please|can you|could you|i want(?:ed)? (?:you )?to|i'd like (?:you )?to|i need (?:you )?to)\b[ ,]+)*(?:make|write|draft|prepare|create) (?:me )?(?:a|the) document (?:for|at|on) ((?:unit|line|area|cell|plant|site|station) (?:[a-z]?\d+[a-z]?|[a-z]|one|two|three|four|five|six|seven|eight|nine|ten))\b/i.exec(
      input,
    );
  if (!match) return;
  const tail = input
    .slice(match[0].length)
    .replace(/[,;.!?]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (
    tail &&
    !/^(?:(?:it(?:'s| is)|which is|that is) not in (?:the |this )?(?:app|system)(?: right now| yet)?|it isn't in the app(?: yet)?)(?: (?:but )?(?:don't |do not )?worry about (?:it|that))?(?: let's look at the document)?$/i.test(
      tail,
    )
  )
    return;
  return match[1];
}

const accept = /^(?:yes|yeah|yep|yes please|yeah please|go ahead|yes do it|do it)$/;
const offer =
  /^(?:shall i|would you like me to|do you want me to) (?:make|create|write|draft|prepare) (?:you )?(?:the |that |this |a )?(?:document|sheet|form|briefing|report)(?: now| for you)?$/;

export function onlyAsksToDraft(words: string) {
  const text = normalise(words);
  return offer.test(text) || /^(?:shall i|would you like me to|do you want me to) (?:make|create|write|draft|prepare) (?:the |that |this |a )?(?:speed and waste (?:sheet|document|form)|that for (?:unit|line|cell|area) (?:[a-z]|[0-9]+|one|two|three|four|five|six|seven|eight|nine|ten))(?: now| for you)?$/.test(text);
}

function withPurpose(place: string | undefined, words: string) {
  if (
    !place ||
    !words.trim() ||
    accept.test(normalise(words)) ||
    /^(?:no|stop|cancel|never mind|forget|instead|open|show|take me|go to|send|email|delete|set up|switch|what|why|where|when|how|who)\b/i.test(
      words.trim(),
    ) ||
    words.includes('?')
  )
    return;
  if (writingRequest(words)) {
    return /\b(?:unit|line|area|cell|plant|site|station)\s+(?:[A-Z0-9]|one|two|three)\b/i.test(words)
      ? words
      : words + ' For ' + place + '.';
  }
  return 'Make a document for ' + place + '. ' + words;
}

// Restrict a short answer to the immediately preceding exchange in this conversation.
// Never turn an approval into permission for a record change or an outside action.
export function continuedBrief(words: string, history: readonly ColleagueTurn[]) {
  const turns = history.filter((t) => !t.struck);
  let i = turns.length - 1;
  while (i >= 0 && (turns[i].kind === 'typed' || turns[i].kind === 'said')) i--;
  const last = turns[i];
  if (!last || last.kind !== 'reply' || last.answering) return;
  if (last.documentPlace) return withPurpose(last.documentPlace, words);
  if (
    last.artifactId || last.used?.some(u => u.status === 'done' && u.refs?.some(r => r.kind === 'convreport')) ||
    !accept.test(normalise(words)) ||
    !onlyAsksToDraft(last.text ?? '') ||
    last.used?.some(
      (u) => u.status === 'done' && ['build_report', 'write_document', 'make_report'].includes(u.name),
    )
  )
    return;
  const prior = turns[i - 1];
  if (!prior || (prior.kind !== 'typed' && prior.kind !== 'said')) return;
  const original = prior.text || prior.heard || '';
  const brief = withPurpose(turns[i - 2]?.documentPlace, original) ?? original;
  const offered = normalise(last.text ?? '');
  if (offered.includes('speed and waste') && !(/\bspeed\b/.test(normalise(brief)) && /\bwaste\b/.test(normalise(brief)))) return;
  const location = /\bthat for ((?:unit|line|area|cell) \w+)/.exec(offered);
  if (location && !(' ' + normalise(brief) + ' ').includes(' ' + location[1] + ' ')) return;
  if (!writingRequest(brief) || documentPlace(brief)) return;
  return brief;
}

export function cardAnswer(words: string, standaloneDraft: boolean) {
  const strict = spokenAnswer(words);
  if (strict) return strict;
  if (standaloneDraft && /^(?:yeah|yes|yep)(?: please)?$/.test(normalise(words)))
    return { answer: 'yes' as const, said: words.trim() };
  return null;
}
