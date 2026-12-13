// Keep quantities separate. A run count, a time interval and a setpoint can
// all be present in the same utterance. Never convert a measurement implicitly.
export type StudyRequirements = { start?: number; unit?: 'lb' | 'g'; intervalMinutes?: number };

const digits = ['zero','one','two','three','four','five','six','seven','eight','nine'];
function spokenNumbers(words: string) {
  return words.replace(/\b(a|one|two|three|four|five|six|seven|eight|nine) thousand(?: (?:and )?(one|two|three|four|five|six|seven|eight|nine) hundred)?\b/gi,
    (_, a: string, b?: string) => String((a === 'a' ? 1 : digits.indexOf(a)) * 1000 + (b ? digits.indexOf(b) * 100 : 0)));
}

const speed = /\b(start(?:ing)?(?: the)?(?: line)?(?: speed)?(?: setting)?|speed starts?|initial (?:speed|set ?point)|set ?point|change (?:the )?(?:starting )?speed|actually[,]? use|make that)\s*(?:at|from|of|is|to|:|=)?\s*(\d{1,3}(?:,\d{3})+|\d+)(\.\d+)?\b(?![.,]\d)/g;

export function studyRequirements(request: string): StudyRequirements | undefined {
  const words = spokenNumbers(request.toLowerCase());
  const result: StudyRequirements = {};
  const units = new Set([...words.matchAll(/\b(kg|kgs|kilos?|kilogrammes?|kilograms?|lb|lbs|pounds?|g|grams?|grammes?)\b/g)]
    .map(([unit]) => unit.startsWith('k') ? 'kg' : unit.startsWith('g') ? 'g' : 'lb'));
  if (units.size > 1 || /\b(?:oz|ounces?|tonnes?|tons?|milligrams?|mg|litres?|ml)\b/.test(words)) return;
  if (units.has('lb')) result.unit = 'lb';
  if (units.has('g')) result.unit = 'g';
  for (const match of words.matchAll(speed)) {
    const tail = words.slice((match.index ?? 0) + match[0].length);
    if (/^\s*[-–]?\s*(?:minutes?|mins?|hours?|seconds?|rows?|samples?|readings?|runs?|kg|lb|g|%|am|pm)\b/.test(tail)) continue;
    if (/^\s*(?:[-–:/]\s*\d|%|(?:to|or|and)\s+\d|(?:point|hundred|thousand|twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety)\b)/.test(tail)) return;
    const n = Number(match[2].replace(/,/g, '') + (match[3] ?? ''));
    const correction = /^(?:actually|make that|change)/.test(match[1]);
    if (correction && result.start !== undefined && !/^change/.test(match[1]) &&
        !/^\s*(?:instead\b|[.!?]|$|rpm\b)/.test(tail)) return;
    if (correction && result.start === undefined && !/^change/.test(match[1])) continue;
    if (!correction && result.start !== undefined && result.start !== n) return;
    result.start = n;
  }
  if (result.start === undefined && /\b(?:initial set ?point|set ?point|start(?:ing)? (?:at|from|speed)|speed starts?)\b/.test(words)) return;
  for (const m of words.matchAll(/\b(?:(?:every|sample each|interval of)\s+(\d+)[ -]?(?:minutes?|mins?)|(\d+)[ -]?(?:minutes?|mins?) (?:sampling |sample )?intervals?)\b/g)) {
    const minutes = Number(m[1] ?? m[2]);
    if (!minutes || minutes > 1440 || (result.intervalMinutes && minutes !== result.intervalMinutes)) return;
    result.intervalMinutes = minutes;
  }
  if (/\b(?:intervals?|every|minutes?|mins?|seconds?|hours?)\b/.test(words) && !result.intervalMinutes) return;
  return result;
}

// A bare correction can only apply to an existing setpoint on the selected study.
export function speedEdit(words: string) {
  const m = /^(?:(actually,? use|make that)|(?:change|set) (?:the )?(?:starting |initial )?(?:speed|set ?point) to) (\d{1,3}(?:,\d{3})+|\d+)(\.\d+)?(?: instead)?[.!]?$/i.exec(spokenNumbers(words.toLowerCase()));
  if (!m) return;
  const value = Number(m[2].replace(/,/g, '') + (m[3] ?? ''));
  if (value < 1e8) return { value, implicit: !!m[1] };
}
