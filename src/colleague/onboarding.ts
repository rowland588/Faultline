/* GUIDED ONBOARDING (6 December 2026). A business name does not say what this site makes.
 * She asks one missing fact, then researches only what he confirmed. A name alone is a question, not a search of the mix. */

export interface NamedMachine { maker?: string; model: string }

export interface OnboardingFacts {
  name: string;
  products: readonly string[];
  machines: readonly NamedMachine[];
  lines: readonly string[];
  what?: string;
}

const clean = (rows: readonly string[]): string[] => [...new Set(rows.map(s => s.trim()).filter(Boolean))];

export function nextOnboardingQuestion(f: OnboardingFacts): string | null {
  if (!clean(f.products).length) return 'Which products does this site make?';
  if (!f.machines.some(m => m.model.trim()) && !clean(f.lines).length) return 'Which lines or machines matter here?';
  if (!f.what?.trim()) return 'What does the business actually do at this site?';
  return null;
}

/** What she may look up. A name with nothing confirmed is a light company lookup only. */
export function researchScope(f: OnboardingFacts): { lightCompany: boolean; products: string[]; machines: NamedMachine[] } {
  const products = clean(f.products);
  const machines = f.machines.filter(m => m.model.trim()).map(m => ({ ...(m.maker?.trim() ? { maker: m.maker.trim() } : {}), model: m.model.trim() }));
  return { lightCompany: !!f.name.trim() && products.length === 0 && machines.length === 0, products, machines };
}

/** Naming a business starts with one question. It does not open a search of products, process or machines. */
export function nameOnlyStart(name: string): { searchSpree: false; question: string; lightCompany: true } {
  const question = nextOnboardingQuestion({ name, products: [], machines: [], lines: [] });
  return { searchSpree: false, question: question ?? 'Which products does this site make?', lightCompany: true };
}
