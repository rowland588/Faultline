/* A figure in a document must already be in the photo, his words, or an earlier document.
 * Anything else is marked [unclear]. The layout never invents a number to fill a gap. */

const TOKEN = /\d+(?:[.:]\d+)*/g;

export function figuresIn(text: string): string[] {
  return text.match(TOKEN) ?? [];
}

export function sourcedText(text: string, allowed: readonly string[]): string {
  const have = new Set(figuresIn(allowed.join('\n')));
  return text.replace(TOKEN, token => have.has(token) ? token : '[unclear]');
}

/** True when every figure in the text is in the allowed sources. [unclear] is not a figure. */
export function figuresAreSourced(text: string, allowed: readonly string[]): boolean {
  const have = new Set(figuresIn(allowed.join('\n')));
  return figuresIn(text).every(token => have.has(token));
}
