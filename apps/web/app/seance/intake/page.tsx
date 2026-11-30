import type { Metadata } from 'next';
import { CANONICAL_FIELDS, FAX_FIELD_KEYS, LOW_CONFIDENCE, REQUIRED_FIELDS, SAMPLE_BATCH_CARD } from '@lotzero/ingest';
import { Intake } from '@/components/intake/Intake';

export const metadata: Metadata = { title: 'Upload records' };

// Séance Intake (F1–F3): the ingest package's field lists are read here, on the server, and passed
// down as plain data so the client bundle never imports the parsers.
export default function IntakePage() {
  return (
    <Intake
      csvFields={[...CANONICAL_FIELDS]}
      requiredFields={{ receive: [...REQUIRED_FIELDS.receive], ship: [...REQUIRED_FIELDS.ship] }}
      faxFields={[...FAX_FIELD_KEYS]}
      lowConfidence={LOW_CONFIDENCE}
      sampleBatchCard={SAMPLE_BATCH_CARD}
    />
  );
}
