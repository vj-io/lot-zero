import { describe, expect, it } from 'vitest';
import { Ack997Download } from '@lotzero/core';
import { edi, item, SHIP_FROM_DC, SHIP_TO_STORE } from '../../../../../../packages/x12/src/testing/bfc-edi';
import { POST } from './route';

let n = 0;
const post = (content: string): Promise<Response> => {
  const form = new FormData();
  form.set('file', new File([content], 'asn.edi'));
  return POST(new Request('http://localhost/api/ingest/x12', { method: 'POST', body: form, headers: { 'x-forwarded-for': `10.9.0.${++n}` } }));
};

describe('BFC-R1, R3, R4: POST /api/ingest/x12 (EDI-R1.1)', () => {
  it('BFC-R1: a DC re-shipping a seed lot carries the lot\'s own TLC Source (EDI-R1.1)', async () => {
    const body = await (await post(edi({ shipFrom: SHIP_FROM_DC, shipTo: SHIP_TO_STORE, loops: [item(3, 2, 40, 'TLC-CSK-0931')] }))).json();
    expect(body.events[0].kdes.tlc_source).toBe('0999900000017');
  });
  it('BFC-R3: a lot on a pack loop gives an event (EDI-R1.1)', async () => {
    const body = await (await post(edi({ loops: [['HL*3*2*P', 'REF*LT*TLC-CSK-0931'], item(4, 3, 40)] }))).json();
    expect(body.events.map((e: { lots: { tlc: string }[] }) => e.lots[0]?.tlc)).toEqual(['TLC-CSK-0931']);
  });
  it('BFC-R4: a DUNS ship-to gives no event and a rejecting draft 997 (EDI-R1.1)', async () => {
    const body = await (await post(edi({ shipTo: 'N1*ST*NORTHGATE DC*1*123456789', loops: [item(3, 2, 40, 'TLC-CSK-0931')] }))).json();
    expect(body.events).toEqual([]);
    expect(Ack997Download.parse(body.ack997).status).toBe('R');
  });
});
