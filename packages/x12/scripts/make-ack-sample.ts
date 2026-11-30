// Regenerate samples/ack_997_synthetic.edi from samples/asn_856_synthetic.edi (ACK-R8).
// Run: node --import tsx packages/x12/scripts/make-ack-sample.ts
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { acknowledgeX12 } from '../src/index';
import { SAMPLE_ACK_OPTIONS } from '../src/testing/ack-sample';

const asn = fileURLToPath(new URL('../../../samples/asn_856_synthetic.edi', import.meta.url));
const out = fileURLToPath(new URL('../../../samples/ack_997_synthetic.edi', import.meta.url));
const r = acknowledgeX12(readFileSync(asn, 'utf8'), SAMPLE_ACK_OPTIONS);
if (!r.ok) {
  console.error(JSON.stringify(r.error));
  process.exit(1);
}
writeFileSync(out, r.value.text);
console.log(`wrote ${out}`);
