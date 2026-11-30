import { describe, expect, it } from 'vitest';
import { Ack997Download, DataGap, HoldLine, HoldList, HoldListsResponse, MapNode, MassBalanceRow, TraceLocation } from './api';

const location = {
  locationId: 'loc-p',
  name: 'Plant',
  type: 'processor',
  quantityLb: 9024,
  tlcs: ['a', 'b'],
  side: 'forward',
} as const;

const node = {
  id: 'loc-p',
  name: 'Plant',
  type: 'processor',
  tier: 2,
  affected: true,
  quantityLb: 9024,
  tlcs: ['a', 'b'],
} as const;

const balance = {
  eventId: 'e',
  eventTime: '2026-11-24T08:00:00-08:00',
  locationId: 'loc-p',
  inputLb: 100,
  outputLb: 0,
  flagged: false,
};

describe('BFA-R5 / TE-R2.2: TraceLocation and MapNode split pounds', () => {
  it('parses without inputLb/outputLb and adds no keys', () => {
    expect(TraceLocation.parse(location)).toEqual(location);
    expect(MapNode.parse(node)).toEqual(node);
  });
  it('parses with inputLb/outputLb', () => {
    const split = { inputLb: 4200, outputLb: 4824 };
    expect(TraceLocation.parse({ ...location, ...split })).toEqual({ ...location, ...split });
    expect(MapNode.parse({ ...node, ...split })).toEqual({ ...node, ...split });
  });
  it('rejects negative split pounds', () => {
    expect(TraceLocation.safeParse({ ...location, inputLb: -1 }).success).toBe(false);
    expect(MapNode.safeParse({ ...node, outputLb: -1 }).success).toBe(false);
  });
});

describe('BFA-R3 / TE-R3.1: MassBalanceRow unknown state', () => {
  it('parses a computed row without status and adds no keys', () => {
    expect(MassBalanceRow.parse(balance)).toEqual(balance);
  });
  it('parses an unknown row', () => {
    const unknown = { ...balance, status: 'unknown', unknownLbTlcs: ['b'] };
    expect(MassBalanceRow.parse(unknown)).toEqual(unknown);
  });
  it('rejects any other status', () => {
    expect(MassBalanceRow.safeParse({ ...balance, status: 'computed' }).success).toBe(false);
  });
});

describe('BFA-R3, BFA-R4 / TE-R4, GC-8: DataGap kinds', () => {
  it.each(['orphan_lot', 'missing_kde', 'no_upstream_events', 'missing_ship', 'mass_balance', 'missing_cte', 'mass_balance_unknown'])(
    'accepts %s',
    (kind) => {
      expect(DataGap.safeParse({ kind, message: 'm' }).success).toBe(true);
    },
  );
  it('rejects an unknown kind', () => {
    expect(DataGap.safeParse({ kind: 'other', message: 'm' }).success).toBe(false);
  });
});

describe('RA-R2.4 / RA-R5.3: Hold List schemas', () => {
  const line = {
    tlc: 'TLC-A',
    product: 'Kit',
    quantity: 40,
    uom: 'CA',
    lb: 360,
    receivedAt: '2026-11-24T08:00:00-08:00',
    shipFrom: 'Northgate DC',
    refDocType: 'ASN',
    refDocNumber: 'A-1',
    via: 'receive',
    eventIds: ['e1'],
  } as const;
  const list = {
    locationId: 'loc-s1',
    name: 'Store 1',
    type: 'store',
    lines: [line],
    totals: { lots: 1, quantityByUom: [{ uom: 'CA', quantity: 40 }], lb: 360, lbComplete: true },
  } as const;

  it('RA-R5.3: a valid list and response parse and add no keys', () => {
    expect(HoldList.parse(list)).toEqual(list);
    const res = { rootTlc: 'TLC-A', generatedAt: '2026-11-24T09:00:00-08:00', lists: [list] };
    expect(HoldListsResponse.parse(res)).toEqual(res);
  });
  it('RA-R2.4: lb null parses (unknown pounds)', () => {
    expect(HoldList.safeParse({ ...list, lines: [{ ...line, lb: null }] }).success).toBe(true);
  });
  it('RA-R2.4: negative quantity, empty eventIds and type farm are rejected', () => {
    expect(HoldList.safeParse({ ...list, lines: [{ ...line, quantity: -1 }] }).success).toBe(false);
    expect(HoldList.safeParse({ ...list, lines: [{ ...line, eventIds: [] }] }).success).toBe(false);
    expect(HoldList.safeParse({ ...list, type: 'farm' }).success).toBe(false);
  });
});

describe('Ack997Download (ACK-R2.4)', () => {
  it('accepts a draft and rejects an unknown status, a non-ISA text or an unsafe file name', () => {
    const ok = { fileName: 'ack_997_000000412.edi', text: 'ISA*00*~', status: 'E' };
    expect(Ack997Download.safeParse(ok).success).toBe(true);
    expect(Ack997Download.safeParse({ ...ok, status: 'X' }).success).toBe(false);
    expect(Ack997Download.safeParse({ ...ok, text: 'GS*FA~' }).success).toBe(false);
    expect(Ack997Download.safeParse({ ...ok, fileName: '../x.edi' }).success).toBe(false);
  });
});

describe('HoldLine.via (BFR-R1 · RA-R2.1)', () => {
  const base = { tlc: 'T', product: 'P', quantity: 1, uom: 'CA', lb: null, receivedAt: '2026-11-23T08:00:00-08:00', shipFrom: '', refDocType: '', refDocNumber: '', eventIds: ['e1'] };
  it('BFR-R1: accepts receive, ship and receive_and_ship; rejects other values', () => {
    for (const via of ['receive', 'ship', 'receive_and_ship']) expect(HoldLine.safeParse({ ...base, via }).success).toBe(true);
    expect(HoldLine.safeParse({ ...base, via: 'both' }).success).toBe(false);
  });
});
