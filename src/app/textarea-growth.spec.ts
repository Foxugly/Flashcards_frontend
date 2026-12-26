import { readFileSync, readdirSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

describe('growing text fields', () => {
  it('none uses autoResize: it scrolls the dialog back up at every keystroke (see _textarea.scss)', () => {
    const files = readdirSync('src/app', { recursive: true, encoding: 'utf8' }).filter((f) => /\.(html|ts)$/.test(f) && !f.endsWith('.spec.ts'));
    expect(files.length).toBeGreaterThan(50);
    expect(files.filter((f) => readFileSync(`src/app/${f}`, 'utf8').includes('autoResize'))).toEqual([]);
  });
});
