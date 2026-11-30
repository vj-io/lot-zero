import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const dir = new URL('./', import.meta.url);
const sources = readdirSync(dir, { recursive: true })
  .map(String)
  .filter((n) => n.endsWith('.ts') && !/\.test\.ts$/.test(n))
  .map((n) => ({ name: n, text: readFileSync(new URL(n, dir), 'utf8') }));

describe('chat sources', () => {
  it('CHAT-R12.5: the scan sees the chat modules', () => {
    expect(sources.map((s) => s.name)).toEqual(expect.arrayContaining(['batch-card.ts', 'confirm.ts', 'telegram.ts', 'whatsapp.ts', 'testing/arbitraries.ts']));
  });
  it('CHAT-R11.1/R11.5: no process.env, fetch( or logging call in any non-test chat file', () => {
    for (const s of sources) {
      expect(s.text, s.name).not.toMatch(/process\.env/);
      expect(s.text, s.name).not.toMatch(/\bfetch\s*\(/);
      expect(s.text, s.name).not.toMatch(/console\.\w+\s*\(/);
    }
  });
});
