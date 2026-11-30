import { describe, expect, it } from 'vitest';
import { formatLb, locationPounds } from './format';

// Bug condition exploration test (.kiro/specs/bugfix-auditor-2026-11-30, task 1), written before the fix.
describe('locationPounds (BFA-R5 / TE-R2.2, UI table twin)', () => {
  it('BFA-R5 / TE-R2.2: shows traced input and output pounds separately when both exist, else formatLb(quantityLb)', () => {
    expect(locationPounds({ quantityLb: 9024, inputLb: 4200, outputLb: 4824 })).toBe('4,200 lb in · 4,824 lb out');
    expect(locationPounds({ quantityLb: 220 })).toBe(formatLb(220));
  });
});

import { copyLabel } from './format';

describe('copyLabel (BFD-R7 / UI-R8)', () => {
  it('BFD-R7 / UI-R8: lower-cases a leading ordinary word but keeps an acronym', () => {
    expect(copyLabel('MCP config (for example .kiro/settings/mcp.json)')).toBe('Copy MCP config (for example .kiro/settings/mcp.json)');
    expect(copyLabel('Install command (Kiro CLI)')).toBe('Copy install command (Kiro CLI)');
    expect(copyLabel('Remote MCP URL')).toBe('Copy remote MCP URL');
    expect(copyLabel('Headless check')).toBe('Copy headless check');
  });
});

import { outExceedsIn } from './format';

describe('outExceedsIn (BFD-R6 / UI-R2)', () => {
  it('BFD-R6 / UI-R2: true only when pounds out are above pounds in', () => {
    expect(outExceedsIn({ inputLb: 4200, outputLb: 4824 })).toBe(true);
    expect(outExceedsIn({ inputLb: 4200, outputLb: 4200 })).toBe(false);
    expect(outExceedsIn({ inputLb: 4824, outputLb: 4200 })).toBe(false);
    expect(outExceedsIn({ quantityLb: 10 })).toBe(false);
    expect(outExceedsIn({ inputLb: 4200 })).toBe(false);
  });
});

import { scopeProductPhrase } from './format';

describe('scopeProductPhrase (BFS-R6)', () => {
  const names = new Map([['CSK', 'Caesar Kit 12 oz'], ['GDK', 'Garden Kit 10 oz'], ['SRM', 'Shredded Romaine 2 lb']]);
  it('BFS-R6 / 2.17: names the products when every code is known', () => {
    expect(scopeProductPhrase(['CSK', 'GDK', 'SRM'], names)).toBe('every Caesar Kit 12 oz, Garden Kit 10 oz and Shredded Romaine 2 lb lot');
    expect(scopeProductPhrase(['CSK'], names)).toBe('every Caesar Kit 12 oz lot');
  });
  it('BFS-R6 / 2.17: never shows a code-name fallback; plain wording until the names are known', () => {
    expect(scopeProductPhrase(['CSK', 'GDK', 'SRM'], new Map())).toBe('every lot of the same products');
    expect(scopeProductPhrase(['CSK', 'XYZ'], names)).toBe('every lot of the same products');
    expect(scopeProductPhrase([], names)).toBe('every lot of the same products');
    expect(scopeProductPhrase(['CSK', 'GDK'], new Map([['CSK', 'Caesar Kit 12 oz']]))).not.toMatch(/\b[A-Z]{3} products\b/);
  });
});
