import { afterEach, describe, expect, it, vi } from 'vitest';
import { err, ok } from '@lotzero/core';
import { SampleProvider, type ExtractionProvider, type FaxExtraction } from '../fax';
import { extractBatchCardPhoto, PHOTO_NOT_CONFIGURED_MESSAGE } from './photo';

const jpeg = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3]);

afterEach(() => vi.unstubAllGlobals());

describe('extractBatchCardPhoto', () => {
  it('CHAT-R4.1: a provider success is forced to batch_card', async () => {
    const extraction: FaxExtraction = { documentType: 'coa', tlc: { value: 'TLC-AAA-0001', confidence: 0.9 } };
    const provider: ExtractionProvider = { name: 'stub', extract: async () => ok(extraction) };
    const out = await extractBatchCardPhoto(jpeg, provider);
    expect(out).toMatchObject({ status: 'extracted', provider: 'stub', extraction: { documentType: 'batch_card', tlc: { value: 'TLC-AAA-0001' } } });
  });

  it('CHAT-R4.1: SampleProvider with unknown bytes and an undefined provider give not_configured', async () => {
    expect(await extractBatchCardPhoto(jpeg, new SampleProvider())).toMatchObject({ status: 'not_configured', message: PHOTO_NOT_CONFIGURED_MESSAGE });
    expect(await extractBatchCardPhoto(jpeg, undefined)).toEqual({ status: 'not_configured', message: PHOTO_NOT_CONFIGURED_MESSAGE });
  });

  it('CHAT-R4.2: PDF and random bytes give UNSUPPORTED_TYPE', async () => {
    const provider: ExtractionProvider = { name: 'stub', extract: async () => err({ code: 'PROVIDER_ERROR', message: 'unused' }) };
    expect(await extractBatchCardPhoto(new TextEncoder().encode('%PDF-1.7'), provider)).toMatchObject({ status: 'error', code: 'UNSUPPORTED_TYPE' });
    expect(await extractBatchCardPhoto(new Uint8Array([1, 2, 3]), provider)).toMatchObject({ status: 'error', code: 'UNSUPPORTED_TYPE' });
    expect(await extractBatchCardPhoto(new Uint8Array(), provider)).toMatchObject({ status: 'error', code: 'UNSUPPORTED_TYPE' });
  });

  it('CHAT-R4.2: other provider errors are passed through', async () => {
    const provider: ExtractionProvider = { name: 'stub', extract: async () => err({ code: 'INVALID_OUTPUT', message: 'bad shape' }) };
    expect(await extractBatchCardPhoto(jpeg, provider)).toEqual({ status: 'error', code: 'INVALID_OUTPUT', message: 'bad shape' });
  });

  it('CHAT-R11.5: fetch is never called', async () => {
    const spy = vi.fn();
    vi.stubGlobal('fetch', spy);
    await extractBatchCardPhoto(jpeg, new SampleProvider());
    await extractBatchCardPhoto(jpeg, undefined);
    expect(spy).not.toHaveBeenCalled();
  });
});
