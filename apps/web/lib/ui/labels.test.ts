import { describe, expect, it } from 'vitest';
import { SAMPLE_PROVIDER_LABEL } from '@lotzero/ingest';
import { TEMPLATE_LABEL } from '../crew/model';
import { chatReadBy, crewModelLabel, providerLabel } from './labels';

// BFD-R7 / FAX-R3, GC-2: demo-mode labels are mapped at display time; the server values keep their text.

describe('display labels (BFD-R7 / FAX-R3, GC-2)', () => {
  it('BFD-R7 / FAX-R3: the bundled sample extraction reads as demo mode and does not imply a model ran', () => {
    expect(providerLabel(SAMPLE_PROVIDER_LABEL)).toBe('Demo mode: bundled sample extraction. Connect a vision model to read your own faxes.');
  });
  it('BFD-R7 / GC-2: a template run says a template wrote the text and no model ran', () => {
    const t = crewModelLabel(TEMPLATE_LABEL);
    expect(t).toMatch(/template wrote/i);
    expect(t).toMatch(/no model ran/i);
    expect(t).not.toContain('no model key configured');
  });
  it('BFD-R7 / FAX-R3: other strings pass through unchanged', () => {
    expect(providerLabel('Claude vision')).toBe('Claude vision');
    expect(crewModelLabel('claude-opus-5-5')).toBe('claude-opus-5-5');
  });
  it('BFD-R7 / CHAT-R10: the chat reader is described in plain words, with no parser id or channel name', () => {
    const s = chatReadBy('batch-card-parser', 'telegram');
    expect(s).not.toContain('batch-card-parser');
    expect(s).not.toContain('telegram');
    expect(s).toMatch(/not a model|no model/i);
  });
});
