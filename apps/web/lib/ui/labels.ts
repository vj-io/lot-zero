// Display labels for demo mode (BFD-R7 / FAX-R3, GC-2). The server strings keep their values
// (SAMPLE_PROVIDER_LABEL in packages/ingest, TEMPLATE_LABEL in lib/crew/model.ts); they are mapped here, at display
// time, to product language that does not imply a model ran. labels.test.ts checks the literals below against both.

const SAMPLE_PROVIDER_SERVER_LABEL = 'Bundled sample extraction — no vision model configured';
const TEMPLATE_SERVER_LABEL = 'template (no model key configured)';

export const DEMO_EXTRACTION_LABEL = 'Demo mode: bundled sample extraction. Connect a vision model to read your own faxes.';
export const DEMO_CREW_LABEL = 'Demo mode: a template wrote the narrative and the draft. No model ran. Connect a model key to have one write them.';

/** The label under a fax or scan: "Read by: …". */
export function providerLabel(raw: string): string {
  return raw === SAMPLE_PROVIDER_SERVER_LABEL ? DEMO_EXTRACTION_LABEL : raw;
}

/** The "written by" line of a Ghost Crew run. */
export function crewModelLabel(raw: string): string {
  return raw === TEMPLATE_SERVER_LABEL ? DEMO_CREW_LABEL : raw;
}

/** Who read a simulated chat message, in plain words (CHAT-R10). The parser id and the channel name stay off the page. */
export function chatReadBy(_provider: string, _channel: string): string {
  return 'Read by: the built-in batch-card reader (a fixed parser, not a model).';
}
