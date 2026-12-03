import type { GatewayTurn } from './conversation';

// Leave room for matching exchanges, attached photos and the current task inside the gateway's limits.
const recentTurns = 40;
const recentChars = 48_000;
const recallChars = 24_000;
const turnChars = 12_000;
const omission = '\n[… excerpt …]\n';
export const historyNotice = 'Conversation history is excerpted. An absent detail may have been discussed earlier. Ask if you need it.';

// A question about what was said is not an instruction to carry out the action being remembered.
export function asksForChatRecall(text: string): boolean {
  const words = text.trim().toLowerCase().replace(/^luna[, ]+/, '').replace(/^please\s+/, '');
  if (!/^(?:what|which|who|when|why|how|did|remind me|can you remind me)\b/.test(words)) return false;
  const recall = /\b(?:did (?:we|i|you|they) (?:agree|say|decide|call|mean|discuss|tell|name)|(?:we|i|you) (?:agreed|said|called|decided|discussed|named)|earlier in (?:this|our) chat)\b/.test(words);
  const nextRequest = /(?:[?!.;,:]|\b(?:and|then|also))\s*(?:(?:and|then|also|please|can you|could you)\s+)*(?:make|create|build|update|mark|send|save|add|set|start|finish|continue|change|record|write|draft|turn|schedule|show|put|do|use|apply|check|remove|delete|archive|rename|open|run|compare|analyse|analyze|email|export|track|log|assign|calculate)\b/.test(words);
  // A second question can still be recall. Leave mixed turns on the ordinary work path.
  const followUps = words.split(/[?!.]+\s+/).slice(1);
  return recall && !nextRequest && followUps.every(part => /^(?:was|were|is|are|did|had)\b/.test(part));
}

function excerpt(turn: GatewayTurn): GatewayTurn {
  if (turn.text.length <= turnChars) return turn;
  const tail = 4_000;
  return { ...turn, text: turn.text.slice(0, turnChars - tail - omission.length) + omission + turn.text.slice(-tail) };
}

const common = new Set('a an and are as at be by did do for i in is it me my of on or our the to we you about again could earlier from have mean please said that their them there these they this what when which with would'.split(' '));
function terms(text: string): Set<string> {
  return new Set((text.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? []).filter(w => !common.has(w)));
}

/** Select actual turns from this chat in their original order. The caller keeps the complete saved record. */
export function conversationWindow(history: GatewayTurn[], questionIndex = history.length - 1, photos: readonly string[] = []) {
  const turns = history.map(excerpt);
  const clipped = turns.some((t, i) => t !== history[i]);
  if (turns.length <= recentTurns && turns.reduce((size, t) => size + t.text.length, 0) <= recentChars)
    return { turns: clipped ? turns : history, excerpted: clipped };

  const keep = new Set<number>();
  let start = turns.length;
  let size = 0;
  while (start > 0 && keep.size < recentTurns && size + turns[start - 1].text.length <= recentChars) {
    start--;
    keep.add(start);
    size += turns[start].text.length;
  }
  if (turns[questionIndex]) keep.add(questionIndex);
  const requestedPhotos = new Set(photos);
  turns.forEach((turn, i) => { if (turn.photo && requestedPhotos.delete(turn.photo)) keep.add(i); });

  // Rank older matches by shared terms. Rare terms such as a machine label outweigh routine shift vocabulary.
  const query = terms(turns[questionIndex]?.text ?? '');
  // A short answer like “Nights” can refer to the subject of Luna’s immediately preceding question.
  const previous = turns[questionIndex - 1];
  const context = query.size <= 4 && previous?.role === 'colleague' && previous.text.length <= 500
    ? terms(previous.text) : new Set<string>();
  const frequency = new Map<string, number>();
  const candidates: { index: number; matches: string[] }[] = [];
  for (let i = 0; i < start; i++) {
    const matches = [...terms(turns[i].text)].filter(word => query.has(word) || context.has(word));
    if (!matches.length) continue;
    for (const word of matches) frequency.set(word, (frequency.get(word) ?? 0) + 1);
    candidates.push({ index: i, matches });
  }
  const ranked = candidates.map(({index, matches}) => ({
    index, score: matches.reduce((sum, word) => sum + (query.has(word) ? 1 : 0.25) / (frequency.get(word) ?? 1), 0),
  })).sort((a, b) => b.score - a.score || b.index - a.index);

  let left = recallChars;
  let exchanges = 0;
  for (const {index} of ranked) {
    if (keep.has(index)) continue;
    const neighbour = turns[index].role === 'person' ? index + 1 : index - 1;
    const pair = turns[neighbour] && turns[neighbour].role !== turns[index].role && !keep.has(neighbour)
      ? [index, neighbour] : [index];
    const chars = pair.reduce((sum, i) => sum + turns[i].text.length, 0);
    if (chars > left) continue;
    for (const i of pair) keep.add(i);
    left -= chars;
    // People often correct the previous exchange without repeating its subject. Carry its next short
    // follow-up and answer together, in order, within the same recall allowance.
    const after = Math.max(index, ...pair) + 1;
    for (let i = after; i < Math.min(after + 2, start); i++) {
      if (keep.has(i)) continue;
      if (turns[i].text.length > Math.min(left, 1_200)) break;
      keep.add(i);
      left -= turns[i].text.length;
    }
    if (++exchanges === 4) break;
  }
  return { turns: turns.filter((_, i) => keep.has(i)), excerpted: clipped || keep.size < turns.length };
}
