/* PHONE TARGETS — five surfaces at 360px stay at least 44px (styles.css, the PHONE TARGETS block).
   The ratchet ceilings are not this test. This one only reads that block. */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const css = readFileSync(join(__dirname, '..', '..', 'styles.css'), 'utf8');
const at = css.indexOf('/* PHONE TARGETS');
const block = at >= 0 ? css.slice(at) : '';

describe('phone targets on the five surfaces', () => {
  it('names Luna, the Factory lines, Actions, a capability study and Present', () => {
    expect(block).toMatch(/\.ai-compose \.ai-tb/);
    expect(block).toMatch(/\.fac-line a\[href\]/);
    expect(block).toMatch(/\.act \.btn/);
    expect(block).toMatch(/\.ie \.btn/);
    expect(block).toMatch(/\.lr-present button/);
  });
  it('every height and width in the block is at least 44px, and it adds no colour', () => {
    const sizes = [...block.matchAll(/min-(?:height|width):\s*(\d+)px/g)].map(m => Number(m[1]));
    expect(sizes.length).toBeGreaterThan(0);
    expect(sizes.every(n => n >= 44)).toBe(true);
    expect(block).not.toMatch(/#[0-9a-fA-F]{3,8}\b/);
    expect(block).not.toMatch(/border-radius:\s*(?!var\()/);
  });
});
