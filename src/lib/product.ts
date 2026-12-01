/** Customer-facing identity. Persisted keys and the application origin identify existing installations. */
export const PRODUCT = {
  /** The name, as written in a sentence. */
  name: 'Luna',
  /** The name as the wordmark sets it. */
  mark: 'LUNA',
  /** The line under the name. */
  line: 'The Operational Improvement System',
  /** The statement. */
  statement: 'Analyse production data, improve your lines and share the results.',
  /** The maker. */
  parent: 'Opex Elevate',
  /** The address. */
  domain: 'faultline.opexelevate.co.uk',
} as const;

/** The conversational identity. */
export const COLLEAGUE = { name: 'Luna', mark: 'LUNA' } as const;

/** A file's name, made by the product: "Luna-export-2026-11-11.xlsx". */
export const productFile = (what: string, ext: string): string => `${PRODUCT.name}-${what}.${ext}`;
