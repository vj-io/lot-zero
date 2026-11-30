import type { ExtractError, ExtractionProvider, FaxExtraction } from '../fax';
import { sniffMediaType } from '../fax';

export const PHOTO_NOT_CONFIGURED_MESSAGE = 'No vision model is configured on this server, so the photo was not read. Type the batch card instead.';
export const MEDIA_DOWNLOAD_DISABLED_MESSAGE = 'Photo received; media download is not enabled on this server';

export type PhotoOutcome =
  | { status: 'extracted'; extraction: FaxExtraction; provider: string }
  | { status: 'not_configured'; message: string }
  | { status: 'error'; code: ExtractError['code']; message: string };

/**
 * Reads a batch-card photo through the existing ExtractionProvider. Calls no chat provider and no network
 * of its own; routes do not use it today (A4) because fetching the media would need a provider API call.
 */
export async function extractBatchCardPhoto(bytes: Uint8Array, provider: ExtractionProvider | undefined): Promise<PhotoOutcome> {
  const mediaType = sniffMediaType(bytes);
  if (mediaType !== 'image/png' && mediaType !== 'image/jpeg') {
    return { status: 'error', code: 'UNSUPPORTED_TYPE', message: 'Only PNG and JPEG photos can be read' };
  }
  if (!provider) return { status: 'not_configured', message: PHOTO_NOT_CONFIGURED_MESSAGE };
  const r = await provider.extract({ bytes, mediaType });
  if (r.ok) return { status: 'extracted', extraction: { ...r.value, documentType: 'batch_card' }, provider: provider.name };
  if (r.error.code === 'NO_EXTRACTOR') return { status: 'not_configured', message: PHOTO_NOT_CONFIGURED_MESSAGE };
  return { status: 'error', code: r.error.code, message: r.error.message };
}
