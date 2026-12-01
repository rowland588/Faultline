/* Luna is the product. Faultline supplies its operational tools. */
export const PRODUCT = {
  /** The name, as written in a sentence. */
  name: 'Luna',
  /** The name as the wordmark sets it. */
  mark: 'Luna',
  /** The line under the name. */
  line: 'The Operational Improvement System',
  /** The statement. */
  statement: 'Operational improvement, from the factory floor to the boardroom',
  /** The maker. */
  parent: 'Opex Elevate',
  /** The address. */
  domain: 'faultline.opexelevate.co.uk',
} as const;

/** Conversational name and visual mark. */
export const COLLEAGUE = { name: 'Luna', mark: 'LUNA' } as const;

/** A file's name, made by the product: "LUNAR-export-2026-11-11.xlsx". */
export const productFile = (what: string, ext: string): string => `${PRODUCT.name}-${what}.${ext}`;
