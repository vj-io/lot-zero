import { describe, expect, it } from 'vitest';
import { contrastRatio } from './contrast';

const HAUNTED = {
  bg: '#0F1513', surface: '#161E1B', surface2: '#1D2723', control: '#6F8279', text: '#E8EEE9', muted: '#A3B3AB', uncertain: '#93A39B',
  danger: '#FF5A4F', ok: '#7CFFB2', accent: '#C9BBFF', onAccent: '#17102E', paper: '#ECE9E0', ink: '#1B1D1A', dangerOnPaper: '#B42318',
};
const LIGHTS = {
  bg: '#F7F8F5', surface: '#FFFFFF', surface2: '#EEF1EC', control: '#7B867F', text: '#17201C', muted: '#4C5953', uncertain: '#5F6B65',
  danger: '#B42318', ok: '#0B7A4B', accent: '#5A3FD6', onAccent: '#FFFFFF', paper: '#FFFFFF', ink: '#17201C', dangerOnPaper: '#B42318',
};

describe('contrastRatio (VR-R2.6)', () => {
  it('matches the worked examples', () => {
    expect(contrastRatio('#E8EEE9', '#0F1513')).toBeCloseTo(15.69, 1);
    expect(contrastRatio('#17102E', '#C9BBFF')).toBeCloseTo(10.47, 1);
    expect(contrastRatio('#FFFFFF', '#5A3FD6')).toBeGreaterThanOrEqual(6.7);
    expect(contrastRatio('#000000', '#FFFFFF')).toBeCloseTo(21, 5);
  });

  for (const [name, t] of [['Haunted', HAUNTED], ['Lights On', LIGHTS]] as const) {
    describe(name, () => {
      const grounds = [t.bg, t.surface, t.surface2];
      it('text, muted, uncertain and danger read at 4.5:1 on every ground', () => {
        for (const g of grounds) for (const fg of [t.text, t.muted, t.uncertain, t.danger, t.ok]) expect(contrastRatio(fg, g)).toBeGreaterThanOrEqual(4.5);
      });
      it('accent and control borders reach 3:1 on every ground', () => {
        for (const g of grounds) for (const fg of [t.accent, t.control]) expect(contrastRatio(fg, g)).toBeGreaterThanOrEqual(3);
      });
      it('on-accent text on accent reaches 6.7:1', () => {
        expect(contrastRatio(t.onAccent, t.accent)).toBeGreaterThanOrEqual(6.7);
      });
      it('ink on paper reads at 4.5:1 and the lot-code underline on paper reaches 3:1', () => {
        expect(contrastRatio(t.ink, t.paper)).toBeGreaterThanOrEqual(4.5);
        expect(contrastRatio(t.dangerOnPaper, t.paper)).toBeGreaterThanOrEqual(3);
      });
    });
  }
});
