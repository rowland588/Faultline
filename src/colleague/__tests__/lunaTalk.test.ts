/* The voice lens's door (10 December): one shared Talk button, mounted once in the frame round every page — not a button per page. */
import { readFileSync } from 'node:fs';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { LunaTalk } from '../LunaTalk';

describe('Talk on every page', () => {
  it('draws one Talk button while Luna is put away, and none on her own pages', () => {
    const html = renderToStaticMarkup(createElement(LunaTalk));
    expect(html).toContain('data-luna-talk');
    expect(html).toContain('Talk');
    expect(renderToStaticMarkup(createElement(LunaTalk, { hidden: true }))).toBe('');
  });
  it('is mounted once, by the frame, and starts her voice the way Today does', () => {
    const frame = readFileSync('src/ui/Frame.tsx', 'utf8');
    expect(frame.match(/<LunaTalk /g)?.length).toBe(1);
    expect(readFileSync('src/colleague/LunaTalk.tsx', 'utf8')).toContain('onClick={talkToLuna}');
  });
});
