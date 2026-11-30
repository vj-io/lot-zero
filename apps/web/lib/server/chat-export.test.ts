// BFR-R2 (FX-R1.2, FXT-R3.5, CHAT-R9.7): a chat-confirmed Transformation exports its TLC Source with name and GLN,
// like seed rows. End to end through the same functions the routes use: confirm → mergeDataset → trace → export.
import { describe, expect, it } from 'vitest';
import { mergeDataset, type SessionData } from '@lotzero/core';
import { buildRows, buildTemplateSheets, TEMPLATE_COLUMN_IDS } from '@lotzero/export';
import { batchCardToEvents, parseBatchCard, SAMPLE_BATCH_CARD, type ChatLotLine, type ConfirmedFields } from '@lotzero/ingest';
import { getSeedDataset, LOC, PINNED_GLNS } from '@lotzero/seed';
import { buildGraph, trace } from '@lotzero/trace';

const cv = (value: string, confidence = 0.95) => ({ value, confidence, edited: false });

function confirmedSample() {
  const ds = getSeedDataset();
  const x = parseBatchCard(SAMPLE_BATCH_CARD);
  if (!x.ok) throw new Error('parse');
  const fields: ConfirmedFields = {};
  if (x.value.atLocation) fields.atLocation = cv(x.value.atLocation.value);
  if (x.value.eventDate) fields.eventDate = cv(x.value.eventDate.value);
  const line = (role: 'input' | 'output') => (l: NonNullable<typeof x.value.inputLots>[number]): ChatLotLine => ({
    role,
    tlc: cv(l.tlc.value),
    ...(l.productName ? { productName: cv(l.productName.value) } : {}),
    quantity: cv(l.quantity?.value ?? ''),
    uom: cv(l.uom?.value ?? ''),
  });
  const lots = [...(x.value.inputLots ?? []).map(line('input')), ...(x.value.outputLots ?? []).map(line('output'))];
  const r = batchCardToEvents({ fields, lots }, { documentType: 'batch_card', cteChoice: 'transform', dataset: ds, tenantId: 'sess_chat_export', jobId: 'job_1' });
  if (!r.ok) throw new Error(r.error.message);
  const session: SessionData = { id: 'sess_chat_export' as SessionData['id'], createdAt: '2026-11-29T00:00:00-08:00', ...r.value.delta };
  return { merged: mergeDataset(ds, session), event: r.value.delta.events[0] };
}

describe('BFR-R2: chat-confirmed transform in the exports', () => {
  const gln = PINNED_GLNS[LOC.plant];
  const { merged, event } = confirmedSample();
  const out = event?.lots.find((l) => l.role === 'output');
  const name = merged.locations.find((l) => l.id === LOC.plant)?.name ?? '';
  const t = trace(buildGraph(merged), out?.tlc ?? '', 'both');
  if (!t.ok) throw new Error(t.error.message);

  it('BFR-R2 / FX-R1.2: sortable column 11 of the transform output rows shows the plant name and its GLN', () => {
    const rows = buildRows(t.value, merged).filter((r) => r.CTE === 'transform' && r['Lot Role'] === 'output');
    expect(rows.length).toBeGreaterThan(0);
    for (const r of rows) expect(r['TLC Source Location Description / Reference']).toBe(`${name} (GLN ${gln})`);
  });

  it('BFR-R2 / FXT-R3.5: the Transformation tab fills the TLC Source location and reference from the plant', () => {
    const sheet = buildTemplateSheets(t.value, merged).find((s) => s.name === 'Transformation');
    const ids = TEMPLATE_COLUMN_IDS.Transformation;
    const rows = (sheet?.rows ?? []).filter((r) => r[ids.indexOf('x.tlc')] !== undefined && event?.lots.some((l) => l.tlc === r[ids.indexOf('x.tlc')]));
    // the input line and the traced output line of the chat event (sibling outputs are not in this trace)
    expect(rows.map((r) => r[ids.indexOf('x.tlc')])).toEqual(expect.arrayContaining([out?.tlc, event?.lots.find((l) => l.role === 'input')?.tlc]));
    for (const r of rows) {
      expect(r[ids.indexOf('src.name')]).toBe(name);
      expect(r[ids.indexOf('src.ref')]).toBe(`GLN ${gln}`);
    }
  });
});
