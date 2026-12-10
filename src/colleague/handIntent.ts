/* "HAND IT OVER", "GIVE ME THE PDF", "EXPORT AS WORD" — the words that ask for the finished report as a file (10 December — Rowland: a report
 * "I can physically hand to someone"). Read in code, whole-line only, so a question about a PDF, or "send the report to Jane" (that is
 * email, colleague/walkReport's neighbour in capabilities/mail), is never taken. Pure. */
export type HandFormat = 'pdf' | 'docx';

const bare = (text: string): string => text.trim().replace(/[“”"]/g, '').replace(/[’‘]/g, "'").replace(/[.!?,]+$/g, '').replace(/\s+/g, ' ').trim().toLowerCase()
  .replace(/^(?:(?:hey|ok(?:ay)?|right|so|and)[,\s]+)?(?:luna[,\s]+)?/, '')
  .replace(/^(?:(?:can|could|would) you |please |let'?s |i(?:'d| would) like (?:you )?to |i want (?:you )?to |go ahead and )+/, '')
  .replace(/[,\s]+(?:please|now|thanks|thank you|luna)$/, '').trim();

const WHAT = String.raw`(?:the |my |our |this |that |a )?(?:walk |line walk )?(?:report|document|walk|note|file)`;
const KIND = String.raw`(pdf|word|docx)(?: file| document| doc| version| copy)?`;
const HAND = new RegExp(String.raw`^hand (?:it |that |this |${WHAT} |everything )?over(?: now)?$|^hand over(?: it| that| this| ${WHAT}| everything)?(?: now)?$`);
const GIVE = new RegExp(String.raw`^(?:give|get|bring|pass) me (?:the |a |my |that |an? )?(?:(?:walk )?report )?(?:as an? |in )?${KIND}(?: of (?:it|${WHAT}))?$`);
const MAKE = new RegExp(String.raw`^(?:export|save|download|make|create|produce|generate|turn|print)(?: out)?(?: it| that| this| ${WHAT})?(?: (?:as|to|into|in))? ?(?:an? |the )?${KIND}$`);
const BARE = /^(?:the )?(pdf)(?: please)?$/;

/** The file asked for, or null when the words are not that request. Word and docx say Word; everything else is the PDF. */
export function handOverIntent(text: string): { format: HandFormat } | null {
  const s = bare(text);
  if (!s || s.length > 90) return null;
  if (HAND.test(s)) return { format: 'pdf' };
  const m = GIVE.exec(s) ?? MAKE.exec(s) ?? BARE.exec(s);
  if (!m) return null;
  return { format: /word|docx/.test(m[1]) ? 'docx' : 'pdf' };
}
