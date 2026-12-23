import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

describe('design contrast guardrails', () => {
  it('never paints an opaque white gradient over global [data-card] surfaces', () => {
    const css = readFileSync(resolve(process.cwd(), 'src/app/globals.css'), 'utf8');
    // Match any opaque white linear-gradient inside the file's global card rule
    expect(css).not.toMatch(/linear-gradient\(160deg,\s*rgba\(255,\s*255,\s*255,\s*0\.9/);
  });

  it('defines explicit inverse and plain card variants in globals.css', () => {
    const css = readFileSync(resolve(process.cwd(), 'src/app/globals.css'), 'utf8');
    expect(css).toContain("[data-card-variant='inverse']");
    expect(css).toContain("[data-card-variant='plain']");
  });
});
