// A setting, a row count and a time interval can share a sentence. Resolve a
// quantity only in its own context. Never convert a measured weight silently.
export type StudyRequirements = {
  start?: number;
  unit?: 'lb' | 'g';
  intervalMinutes?: number;
  speedUnit?: 'rpm';
};

const small = 'zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen'.split(' ');
const tens = 'twenty thirty forty fifty sixty seventy eighty ninety'.split(' ');
const numberWords = [...small,...tens,'hundred','thousand','a'];
const token = new RegExp('^(?:' + numberWords.join('|') + ')$');

// Parse only the number after an instruction. In particular "Unit Two" and
// the conjunction in "a thousand and record bread waste" belong to the brief.
function setting(input: string) {
  const numeric = /^(?:\d{1,3}(?:,\d{3})+|\d{1,3}(?:[ \u00a0\u202f]\d{3})+|\d+)(?:\.\d+)?\b(?![.,]\d)/.exec(input);
  if (numeric) return { value:Number(numeric[0].replace(/[,\s]/g,'')), tail:input.slice(numeric[0].length) };
  let tail = input;
  const words: string[] = [];
  while (words.length < 12) {
    const part = /^(?:[ -]+(?:and )?)?([a-z]+)\b/.exec(tail);
    if (!part || !token.test(part[1])) break;
    words.push(part[1]);
    tail = tail.slice(part[0].length);
  }
  if (!words.length) return;
  const single = (word: string) => word === 'a' ? 1 : small.indexOf(word);
  function underThousand(parts: string[]) {
    let value = 0;
    if (parts[1] === 'hundred' && single(parts[0]) > 0 && single(parts[0]) < 10) {
      value = single(parts[0]) * 100;
      parts = parts.slice(2);
    }
    if (!parts.length) return value;
    if (parts.length === 1 && parts[0] !== 'a' && single(parts[0]) >= 0) return value + single(parts[0]);
    const ten = tens.indexOf(parts[0]);
    if (ten < 0 || parts.length > 2) return NaN;
    const ones = parts.length === 1 ? 0 : small.indexOf(parts[1]);
    return ones < 0 || ones > 9 ? NaN : value + (ten + 2) * 10 + ones;
  }
  const k = words.indexOf('thousand');
  if (k === 0) return;
  const high = k < 0 ? 0 : k === 1 && words[0] === 'a' ? 1 : underThousand(words.slice(0,k));
  const value = high * 1000 + underThousand(words.slice(k+1));
  if (Number.isFinite(value)) return {value,tail};
}

const prefix = /\b(start(?:ing)?(?: the)?(?: line)?(?: speed)?(?: setting)?|speed starts?|(?:initial|first) (?:speed|setting|set ?point)|set ?point|(?:change|set) (?:the )?(?:starting |initial )?(?:speed|set ?point)|actually,? use|make that|i meant|correction|no,)\s*(?:(?:at|from|of|is|to)\b|:|=)?\s*/g;
const correction = /^(?:actually|make that|change|i meant|correction|no,)/;
const notSetting = /^\s*[-–]?\s*(?:minutes?|mins?|hours?|seconds?|rows?|samples?|readings?|runs?|kg|lb|g|am|pm)\b/;
const unfinished = /^\s*(?:[-–:/]\s*\d|\d|%|(?:to|or|and)\s+\d|(?:point|hundred|thousand)\b)/;

export function studyRequirements(request: string): StudyRequirements | undefined {
  const words = request.toLowerCase();
  const result: StudyRequirements = {};
  const measures = words.replace(/\b(?:line|unit|cell|site|station|area|plant|product|shift|machine) [a-z]\b/g,'');
  const units = new Set([...measures.matchAll(/\b(kg|kgs|kilos?|kilogrammes?|kilograms?|lb|lbs|pounds?|g|grams?|grammes?)\b/g)]
    .map(([unit]) => unit.startsWith('k') ? 'kg' : unit.startsWith('g') ? 'g' : 'lb'));
  if (units.size > 1 || /\b(?:oz|ounces?|tonnes?|tons?|milligrams?|mg|litres?|ml)\b/.test(words)) return;
  if (units.has('lb')) result.unit = 'lb';
  if (units.has('g')) result.unit = 'g';
  if (/\brpm\b/.test(words)) result.speedUnit = 'rpm';
  for (const match of words.matchAll(prefix)) {
    const source = words.slice((match.index ?? 0) + match[0].length);
    const parsed = setting(source);
    if (!parsed) {
      if (/^(?:initial|first|change|set|speed starts?|start(?:ing)? (?:at|from|speed))/i.test(match[0])) return;
      continue;
    }
    const {value,tail} = parsed;
    if (notSetting.test(tail)) continue;
    if (unfinished.test(tail) || value >= 1e8) return;
    const edit = correction.test(match[1]);
    if (edit && !/^change/.test(match[1])) {
      if (result.start === undefined) continue;
      if (!/^\s*(?:instead\b|[.!?]|$|rpm\b)/.test(tail)) return;
    }
    if (!edit && result.start !== undefined && result.start !== value) return;
    result.start = value;
  }
  for (const m of words.matchAll(/\b(?:(?:every|sample each|interval of)\s+(\d+)[ -]?(?:minutes?|mins?)|(\d+)[ -]?(?:minutes?|mins?) (?:sampling |sample )?intervals?)\b/g)) {
    const minutes = Number(m[1] ?? m[2]);
    if (!minutes || minutes > 1440 || (result.intervalMinutes && minutes !== result.intervalMinutes)) return;
    result.intervalMinutes = minutes;
  }
  if (/\b(?:intervals?|every|minutes?|mins?|seconds?|hours?)\b/.test(words) && !result.intervalMinutes) return;
  return result;
}

export function speedEdit(words: string) {
  const m = /^(?:(actually,? use|make that|(?:sorry,? )?i meant|no,)|(?:change|set) (?:the )?(?:starting |initial )?(?:speed|set ?point) to) (.+)$/i.exec(words.toLowerCase());
  if (!m) return;
  const parsed = setting(m[2]);
  if (parsed && parsed.value < 1e8 && /^(?: instead)?[.!]?$/.test(parsed.tail))
    return {value:parsed.value,implicit:!!m[1]};
}
