import { describe, expect, it } from 'vitest';
import { formatLb, locationPounds } from './format';

// Bug condition exploration test (.kiro/specs/bugfix-auditor-2026-11-30, task 1), written before the fix.
describe('locationPounds (BFA-R5 / TE-R2.2, UI table twin)', () => {
  it('BFA-R5 / TE-R2.2: shows traced input and output pounds separately when both exist, else formatLb(quantityLb)', () => {
    expect(locationPounds({ quantityLb: 9024, inputLb: 4200, outputLb: 4824 })).toBe('4,200 lb in · 4,824 lb out');
    expect(locationPounds({ quantityLb: 220 })).toBe(formatLb(220));
  });
});
