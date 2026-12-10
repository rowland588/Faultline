/* HOUSE RULES FOR REPORTS (10 December — "She learns your playbook"). When the person corrects a report's style — "lead with money", "too
 * wordy", "pictures side by side" — it is kept as a rule of his (on this device: lib/data/investigation/houseRuleStore), applied to the
 * report where it can be (money first, shorter text, larger photos), and sent to Luna with How I work so her words follow it too.
 * Read in code, whole-line, so an ordinary sentence on a walk is never taken for one. Pure. */
/** What the report's order and words can do with a rule (lib/data/investigation/toReport). */
export interface LayoutOptions { photosLarge?: boolean; concise?: boolean }

export interface HouseRule { id: string; text: string; at: number }
export const HOUSE_RULES_MAX = 12;

/** The rules the layout knows, by what is said. */
const KNOWN: readonly { id: string; text: string; says: RegExp }[] = [
  { id: 'money-first', text: 'Lead with the money: the impact first on the summary.', says: /\b(?:lead|start|open) with (?:the )?(?:money|cost|impact|numbers)\b|\bmoney first\b/ },
  { id: 'concise', text: 'Keep it short: plain, few words, no padding.', says: /\btoo (?:wordy|long|much text|many words)\b|\b(?:less|fewer) words\b|\bkeep it (?:short|brief|tight)\b|\b(?:shorter|more concise)\b/ },
  { id: 'photos-side', text: 'Photos side by side, two to a row, large enough to read the screens.', says: /\b(?:pictures|photos|images|screens?)\b.*\bside by side\b|\bside by side\b.*\b(?:pictures|photos|images|screens?)\b/ },
  { id: 'photos-large', text: 'Photos large: one to a row.', says: /\b(?:bigger|larger) (?:pictures|photos|images|screens?)\b|\b(?:pictures|photos|images|screens?) (?:are )?too small\b/ },
  { id: 'one-page-summary', text: 'The summary fits on one page.', says: /\bone[- ]page (?:summary|sheet)\b/ },
  { id: 'owners', text: 'Every action has an owner and a date.', says: /\b(?:every|each|all) actions? (?:needs?|has|have|with) (?:an? )?(?:owner|name)/ },
];
const LEADS = /^(?:(?:the )?report(?: is|'s)? )?(?:lead|start|open) with|^money first|^too wordy|^keep it short|^(?:less|fewer) words|^(?:put (?:the )?)?(?:pictures|photos|screens) side by side|^(?:bigger|larger) (?:pictures|photos)/;

const bare = (t: string) => t.trim().replace(/[“”"]/g, '').replace(/[’‘]/g, "'").replace(/[.!]+$/g, '').replace(/\s+/g, ' ').toLowerCase()
  .replace(/^(?:(?:hey|ok(?:ay)?|right|so)[,\s]+)?(?:luna[,\s]+)?/, '');
/** "the report is too wordy", "lead with money", "house rule: actions in bold", "from now on in reports, …". Null when not a rule. */
export function houseRuleIntent(text: string): { id: string; text: string } | null {
  const s = bare(text);
  if (!s || s.length > 160) return null;
  const said = /^(?:(?:new )?house rule|report rule)[:,\s]+(.{4,})$/.exec(s) ?? /^(?:from now on|in future),? in (?:the |my |our )?reports?,? (.{4,})$/.exec(s);
  const aboutReport = /\b(?:report|summary|pages?|pictures|photos|screens?|layout|one[- ]pager)\b/.test(s);
  for (const k of KNOWN) if (k.says.test(s) && (said || aboutReport || LEADS.test(s))) return { id: k.id, text: k.text };
  if (said) { const body = said[1].trim(); return { id: 'own-' + body.replace(/[^a-z0-9]+/g, '-').slice(0, 40), text: body.charAt(0).toUpperCase() + body.slice(1) + '.' }; }
  return null;
}

/** A rule added: the same rule said again replaces itself; the newest HOUSE_RULES_MAX are kept. */
export function withRule(rules: readonly HouseRule[], r: { id: string; text: string }, at: number): HouseRule[] {
  return [...rules.filter(x => x.id !== r.id), { ...r, at }].slice(-HOUSE_RULES_MAX);
}
/** What the layout does with them. */
export function layoutOfRules(rules: readonly Pick<HouseRule, 'id'>[]): LayoutOptions & { moneyFirst: boolean } {
  const has = (id: string) => rules.some(r => r.id === id);
  return { moneyFirst: has('money-first'), concise: has('concise'), photosLarge: has('photos-large') && !has('photos-side') };
}
/** The rules as Luna is told them, with How I work. */
export function houseRulesText(rules: readonly HouseRule[]): string {
  return rules.length ? 'MY HOUSE RULES FOR REPORTS (follow them in every report, summary and handout): ' + rules.map(r => r.text).join(' ') : '';
}
