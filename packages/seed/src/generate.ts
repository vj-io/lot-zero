// Deterministic seed generator (docs/SEED_DATA_SPEC.md, docs/build/CONTRACT.md "Demo scenario facts").
// Same seed number, same dataset: a seeded PRNG drives every choice; no clock, no Math.random.
import { DEMO_TENANT, EPCIS_TYPE_FOR_CTE, roundLb, toPounds } from '@lotzero/core';
import type { CanonicalEvent, CteType, Dataset, EventLot, Location, LocationType, Lot, LotRole, Product, SourceFormat, TradingPartner } from '@lotzero/core';

export const GENERATOR_VERSION = '1.0.0';
export const DEFAULT_SEED = 412;
export const SCENARIO_TLC = 'TLC-ROM-0412';
/** The 11-25 outputs of the scenario lot: in the seed as transform outputs only (the 856 and CSV samples add the rest). */
export const SCENARIO_LIVE_TLCS = ['TLC-CSK-0931', 'TLC-GDK-0644', 'TLC-SRM-0277'] as const;
/** The seeded store receipt of a TLC nothing else knows (TE-R4.1). */
export const SEED_ORPHAN_TLC = 'TLC-CSK-7731';
/** In the CSV sample only; must exist nowhere in the seed. */
export const ABSENT_TLC = 'TLC-GDK-0999';
export const TIMELINE_START = '2026-10-30';
export const TIMELINE_DAYS = 30; // through 2026-11-28
const OFFSET = '-08:00';

export const LOC = {
  ashgrove: 'loc-ashgrove-farm',
  marrow: 'loc-marrow-field',
  wickerby: 'loc-wickerby-acres',
  coldharbour: 'loc-coldharbour-cooling',
  plant: 'loc-hollow-creek-plant-1',
  northgate: 'loc-northgate-dc',
  southmere: 'loc-southmere-dc',
} as const;
export const storeId = (n: number) => `loc-lantern-market-${String(n).padStart(2, '0')}`;

// ---- PRNG ------------------------------------------------------------------------------------------

export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

class Rng {
  private readonly next: () => number;
  constructor(seed: number) {
    this.next = mulberry32(seed);
  }
  int(min: number, max: number): number {
    return min + Math.floor(this.next() * (max - min + 1));
  }
  chance(p: number): boolean {
    return this.next() < p;
  }
  pick<T>(a: readonly T[]): T {
    return a[this.int(0, a.length - 1)] as T;
  }
  /** k distinct items, in a random order */
  sample<T>(a: readonly T[], k: number): T[] {
    const c = [...a];
    for (let i = 0; i < Math.min(k, c.length); i++) {
      const j = this.int(i, c.length - 1);
      [c[i], c[j]] = [c[j] as T, c[i] as T];
    }
    return c.slice(0, k);
  }
  weighted<T>(entries: readonly (readonly [T, number])[]): T {
    let r = this.next() * entries.reduce((s, [, w]) => s + w, 0);
    for (const [v, w] of entries) if ((r -= w) < 0) return v;
    return (entries[entries.length - 1] as readonly [T, number])[0];
  }
}

// ---- GS1 -------------------------------------------------------------------------------------------

/** GS1 mod-10 check digit for a GLN/GTIN body (weights 3,1,3,… from the right). */
export function gs1CheckDigit(body: string): number {
  let sum = 0;
  for (let i = 0; i < body.length; i++) sum += Number(body[body.length - 1 - i]) * (i % 2 === 0 ? 3 : 1);
  return (10 - (sum % 10)) % 10;
}
const gln = (seq: number) => {
  const body = `09999${String(seq).padStart(7, '0')}`;
  return body + gs1CheckDigit(body);
};
/** Fixed by samples/asn_856_synthetic.edi; kept verbatim even though their check digits are not GS1-valid. */
export const PINNED_GLNS = { [LOC.plant]: '0999900000017', [LOC.northgate]: '0999900000031' } as const;

// ---- Master data -----------------------------------------------------------------------------------

export const PRODUCTS: readonly Product[] = [
  { sku: 'ROM', name: 'Romaine, whole head', kind: 'raw', ftlCategory: 'Leafy greens' },
  { sku: 'GRL', name: 'Green leaf lettuce', kind: 'raw', ftlCategory: 'Leafy greens' },
  { sku: 'CAR', name: 'Shredded carrot', kind: 'raw', ftlCategory: 'Fresh-cut vegetables' },
  { sku: 'CSK', name: 'Caesar Kit 12 oz', gtin: '00099990004120', kind: 'finished', ftlCategory: 'Leafy greens (fresh-cut)', caseWeightLb: 9, eachWeightLb: 0.75 },
  { sku: 'GDK', name: 'Garden Kit 10 oz', gtin: '00099990004137', kind: 'finished', ftlCategory: 'Leafy greens (fresh-cut)', caseWeightLb: 7.5, eachWeightLb: 0.625 },
  { sku: 'SRM', name: 'Shredded Romaine 2 lb', gtin: '00099990004144', kind: 'finished', ftlCategory: 'Leafy greens (fresh-cut)', caseWeightLb: 12, eachWeightLb: 2 },
];
type Sku = 'ROM' | 'GRL' | 'CAR' | 'CSK' | 'GDK' | 'SRM';
const product = (sku: Sku) => PRODUCTS.find((p) => p.sku === sku) as Product;

export const PARTNERS: readonly TradingPartner[] = [
  { id: 'tp-ashgrove-farm', tenantId: DEMO_TENANT, name: 'Ashgrove Farm', locationId: LOC.ashgrove },
  { id: 'tp-marrow-field', tenantId: DEMO_TENANT, name: 'Marrow Field', locationId: LOC.marrow },
  { id: 'tp-wickerby-acres', tenantId: DEMO_TENANT, name: 'Wickerby Acres', locationId: LOC.wickerby },
  { id: 'tp-coldharbour-cooling', tenantId: DEMO_TENANT, name: 'Coldharbour Cooling', locationId: LOC.coldharbour },
  // carrot supplier: no location and no upstream events — a deliberate data gap
  { id: 'tp-fernhollow-root-co', tenantId: DEMO_TENANT, name: 'Fernhollow Root Co.' },
];
const CARROT_SUPPLIER = 'tp-fernhollow-root-co';

const STORE_TOWNS = ['Briarwick', 'Fenmoor', 'Gloamfield', 'Mistvale', 'Owlbridge', 'Cinderbrook', 'Duskwater', 'Ravenmoor', 'Wraithby', 'Hearthstead'];

function buildLocations(rng: Rng): Location[] {
  const loc = (id: string, name: string, type: LocationType, seq: number, city: string, x: number, parentId?: string): Location => ({
    id,
    tenantId: DEMO_TENANT,
    gln: (PINNED_GLNS as Record<string, string>)[id] ?? gln(seq),
    name,
    type,
    city,
    // fictional grid coordinates, not real places
    lat: rng.int(0, 1000) / 100,
    lng: (x * 100 + rng.int(0, 150)) / 100,
    ...(parentId ? { parentId } : {}),
  });
  const out: Location[] = [
    loc(LOC.ashgrove, 'Ashgrove Farm', 'farm', 11, 'Ashgrove', 0),
    loc(LOC.marrow, 'Marrow Field', 'farm', 12, 'Marrowdale', 0),
    loc(LOC.wickerby, 'Wickerby Acres', 'farm', 13, 'Wickerby', 0),
    loc(LOC.coldharbour, 'Coldharbour Cooling', 'cooler', 21, 'Coldharbour', 4),
    loc(LOC.plant, 'Hollow Creek Plant 1', 'processor', 1, 'Ashford', 8),
    loc(LOC.northgate, 'Northgate DC', 'dc', 3, 'Northgate', 12),
    loc(LOC.southmere, 'Southmere DC', 'dc', 4, 'Southmere', 12),
  ];
  for (let n = 1; n <= 40; n++) {
    const dc = n <= 24 ? LOC.northgate : LOC.southmere;
    const town = STORE_TOWNS[n <= 24 ? Math.floor((n - 1) / 4) : 6 + Math.floor((n - 25) / 4)] as string;
    out.push(loc(storeId(n), `Lantern Market #${String(n).padStart(2, '0')}`, 'store', 100 + n, town, 16, dc));
  }
  return out;
}

// ---- Event drafting --------------------------------------------------------------------------------

type Channel =
  | 'harvest' | 'farmShip' | 'coolerReceive' | 'cool' | 'coolerShip' | 'plantReceive'
  | 'transform' | 'plantShip' | 'dcReceive' | 'dcShip' | 'storeReceive';
/** Tuned so the whole seed lands near 60% x12, 25% csv, 10% fax, 5% whatsapp. */
const FORMAT_MIX: Record<Channel, readonly (readonly [SourceFormat, number])[]> = {
  harvest: [['whatsapp', 5], ['csv', 3], ['fax', 2]],
  farmShip: [['csv', 6], ['whatsapp', 4]],
  coolerReceive: [['fax', 7], ['csv', 3]],
  cool: [['fax', 1]],
  coolerShip: [['fax', 6], ['x12', 4]],
  plantReceive: [['x12', 6], ['csv', 4]],
  transform: [['csv', 6], ['whatsapp', 4]],
  plantShip: [['x12', 1]],
  dcReceive: [['x12', 9], ['csv', 1]],
  dcShip: [['x12', 19], ['csv', 1]],
  storeReceive: [['csv', 45], ['x12', 36], ['fax', 13], ['whatsapp', 6]],
};

interface Draft {
  t: number; // minutes since TIMELINE_START 00:00
  cteType: CteType;
  locationId: string;
  fromLocationId?: string;
  toLocationId?: string;
  lots: EventLot[];
  kdes: Record<string, string>;
  sourceFormat: SourceFormat;
  confidence: number;
}

const DAY = 1440;
const END = TIMELINE_DAYS * DAY;
const pad = (n: number, w: number) => String(n).padStart(w, '0');
const dateOf = (dayIndex: number) => {
  const [y, m, d] = TIMELINE_START.split('-').map(Number) as [number, number, number];
  return new Date(Date.UTC(y, m - 1, d + dayIndex)).toISOString().slice(0, 10);
};
export const dayIndexOf = (date: string) => Math.round((Date.parse(`${date}T00:00:00Z`) - Date.parse(`${TIMELINE_START}T00:00:00Z`)) / 86_400_000);
const isoAt = (t: number) => `${dateOf(Math.floor(t / DAY))}T${pad(Math.floor((t % DAY) / 60), 2)}:${pad(t % 60, 2)}:00${OFFSET}`;
const ymd = (t: number) => dateOf(Math.floor(t / DAY)).replaceAll('-', '');
const at = (day: number, hh: number, mm: number) => day * DAY + hh * 60 + mm;

const RESERVED_TLCS = new Set([SCENARIO_TLC, ...SCENARIO_LIVE_TLCS, SEED_ORPHAN_TLC, ABSENT_TLC]);
/** Reference numbers used by samples/*; generic numbering skips them (BOL-CH-220417 is used on purpose). */
const RESERVED_REFS = new Set(['BOL-HC-778812', 'BOL-NG-100231', 'BOL-NG-100232', 'BOL-NG-100233', 'BOL-NG-100234', 'BOL-CH-220417', 'ASN-HC-20261126-07', 'PO-NG-551207']);
const FARM_CODE: Record<string, string> = { [LOC.ashgrove]: 'AF', [LOC.marrow]: 'MF', [LOC.wickerby]: 'WA' };
const DC_CODE: Record<string, string> = { [LOC.northgate]: 'NG', [LOC.southmere]: 'SM' };

class Generator {
  readonly rng: Rng;
  readonly locations: Location[];
  readonly lots = new Map<string, Lot>();
  readonly drafts: Draft[] = [];
  private readonly glnOf: Map<string, string>;
  private readonly usedTlcs = new Set<string>();
  private readonly counters = new Map<string, number>();
  private readonly storeBols = new Map<string, string>();

  constructor(seed: number) {
    this.rng = new Rng(seed);
    this.locations = buildLocations(this.rng);
    this.glnOf = new Map(this.locations.map((l) => [l.id, l.gln ?? '']));
  }

  gln(id: string): string {
    return this.glnOf.get(id) ?? '';
  }

  storesOf(dc: string): string[] {
    return this.locations.filter((l) => l.parentId === dc).map((l) => l.id);
  }

  /** Next reference number for a prefix, skipping numbers the sample files use. */
  ref(prefix: string, width: number, start: number): string {
    for (;;) {
      const n = (this.counters.get(prefix) ?? start - 1) + 1;
      this.counters.set(prefix, n);
      const r = `${prefix}${pad(n, width)}`;
      if (!RESERVED_REFS.has(r)) return r;
    }
  }

  /** One BOL per truck: DC → store on one day. */
  storeBol(dc: string, store: string, day: number): string {
    const k = `${dc}|${store}|${day}`;
    let b = this.storeBols.get(k);
    if (!b) this.storeBols.set(k, (b = this.ref(`BOL-${DC_CODE[dc]}-`, 6, 200001)));
    return b;
  }

  newTlc(sku: Sku): string {
    for (;;) {
      const tlc = `TLC-${sku}-${pad(this.rng.int(1, 9999), 4)}`;
      if (!RESERVED_TLCS.has(tlc) && !this.usedTlcs.has(tlc)) return this.claim(tlc);
    }
  }

  claim(tlc: string): string {
    this.usedTlcs.add(tlc);
    return tlc;
  }

  addLot(tlc: string, sku: Sku, t: number, sourceLocationId?: string, isOrphan = false): void {
    const p = product(sku);
    this.lots.set(tlc, {
      tenantId: DEMO_TENANT,
      tlc,
      productName: p.name,
      sku,
      ...(p.gtin ? { gtin: p.gtin } : {}),
      ...(p.ftlCategory ? { ftlCategory: p.ftlCategory } : {}),
      ...(sourceLocationId ? { sourceLocationId } : {}),
      isOrphan,
      createdAt: isoAt(t),
    });
  }

  lot(tlc: string, sku: Sku, role: LotRole, quantity: number, uom: 'LB' | 'CA'): EventLot {
    const lb = toPounds(quantity, uom, product(sku));
    return { tlc, role, quantity, uom, ...(lb.ok ? { quantityLb: roundLb(lb.value) } : {}) };
  }

  format(channel: Channel): { sourceFormat: SourceFormat; confidence: number } {
    const sourceFormat = this.rng.weighted(FORMAT_MIX[channel]);
    const confidence = sourceFormat === 'fax' || sourceFormat === 'whatsapp' ? this.rng.int(82, 99) / 100 : 1;
    return { sourceFormat, confidence };
  }

  /** Records the event unless it falls after the timeline; returns false so the caller stops that flow. */
  emit(d: Omit<Draft, 'sourceFormat' | 'confidence'>, channel: Channel, fixed?: { sourceFormat: SourceFormat; confidence: number }): boolean {
    if (d.t >= END) return false;
    this.drafts.push({ ...d, ...(fixed ?? this.format(channel)) });
    return true;
  }

  /** ship + matching receive; returns the receive time, or undefined when the timeline ended first. */
  move(
    t: number,
    from: string,
    to: string,
    lot: EventLot,
    kdes: Record<string, string>,
    channels: [Channel, Channel],
    receiveAfter: [number, number],
  ): number | undefined {
    if (!this.emit({ t, cteType: 'ship', locationId: from, fromLocationId: from, toLocationId: to, lots: [lot], kdes }, channels[0])) return undefined;
    const rt = t + this.rng.int(...receiveAfter);
    if (!this.emit({ t: rt, cteType: 'receive', locationId: to, fromLocationId: from, toLocationId: to, lots: [lot], kdes }, channels[1])) return undefined;
    return rt;
  }

  /**
   * Field of a harvest. The block is always drawn, so the RNG stream (and every other generated value) is unchanged;
   * Patient Zero is pinned to Block 7, the field the landing page and the faxed cooling record name (BFS-R3).
   */
  private fieldName(tlc: string): string {
    const block = this.rng.int(1, 12);
    return tlc === SCENARIO_TLC ? 'Block 7' : `Block ${block}`;
  }

  harvest(tlc: string, sku: Sku, farm: string, lb: number, t: number): void {
    this.addLot(tlc, sku, t, farm);
    this.emit(
      {
        t,
        cteType: 'harvest',
        locationId: farm,
        lots: [this.lot(tlc, sku, 'subject', lb, 'LB')],
        kdes: {
          harvest_date: dateOf(Math.floor(t / DAY)),
          field_name: this.fieldName(tlc),
          ref_doc_type: 'Harvest Log',
          ref_doc_number: this.ref(`HL-${FARM_CODE[farm]}-${ymd(t)}-`, 2, 1),
        },
      },
      'harvest',
    );
  }

  /** harvest → farm→cooler → cool → cooler→plant (next day). Returns the TLC when the plant received it. */
  rawLot(day: number, farm: string, sku: 'ROM' | 'GRL', lb: number): string | undefined {
    const tlc = this.newTlc(sku);
    const ht = at(day, this.rng.int(6, 9), this.rng.int(0, 59));
    this.harvest(tlc, sku, farm, lb, ht);
    const l = this.lot(tlc, sku, 'subject', lb, 'LB');
    const src = { tlc_source: this.gln(farm) };
    const bol = this.ref(`BOL-${FARM_CODE[farm]}-`, 6, 200001);
    const ct = this.move(at(day, this.rng.int(12, 14), this.rng.int(0, 59)), farm, LOC.coldharbour, l, { ref_doc_type: 'BOL', ref_doc_number: bol, ...src }, ['farmShip', 'coolerReceive'], [60, 150]);
    if (ct === undefined) return undefined;
    const coolT = ct + this.rng.int(60, 180);
    if (
      !this.emit(
        {
          t: coolT,
          cteType: 'cool',
          locationId: LOC.coldharbour,
          lots: [l],
          kdes: { cooling_date: dateOf(Math.floor(coolT / DAY)), harvest_location: this.gln(farm), ref_doc_type: 'Cooling Record', ref_doc_number: this.ref('CR-CH-', 6, 200001) },
        },
        'cool',
      )
    )
      return undefined;
    const pt = this.move(
      at(day + 1, this.rng.int(4, 5), this.rng.int(0, 59)),
      LOC.coldharbour,
      LOC.plant,
      l,
      { ref_doc_type: 'BOL', ref_doc_number: this.ref('BOL-CH-', 6, 200001), ...src },
      ['coolerShip', 'plantReceive'],
      [60, 120],
    );
    return pt === undefined ? undefined : tlc;
  }

  transform(t: number, inputs: EventLot[], outputs: EventLot[], extraKdes: Record<string, string> = {}): boolean {
    return this.emit(
      {
        t,
        cteType: 'transform',
        locationId: LOC.plant,
        lots: [...inputs, ...outputs],
        kdes: {
          tlc_source: this.gln(LOC.plant),
          ref_doc_type: 'Batch Record',
          ref_doc_number: this.ref(`BR-HC-${ymd(t)}-`, 2, 1),
          pack_date: dateOf(Math.floor(t / DAY)),
          ...extraKdes,
        },
      },
      'transform',
    );
  }

  /** A carrot lot from the 4th-party supplier: a transform input with no upstream events. */
  carrot(t: number, lb: number): { input: EventLot; kdes: Record<string, string> } {
    const tlc = this.newTlc('CAR');
    this.addLot(tlc, 'CAR', t);
    return { input: this.lot(tlc, 'CAR', 'input', lb, 'LB'), kdes: { [`supplier:${tlc}`]: CARROT_SUPPLIER } };
  }

  finished(sku: 'CSK' | 'GDK' | 'SRM', lb: number, t: number, tlc?: string): { tlc: string; sku: 'CSK' | 'GDK' | 'SRM'; cases: number; out: EventLot } {
    const code = tlc ? this.claim(tlc) : this.newTlc(sku);
    const cases = Math.floor(lb / (product(sku).caseWeightLb ?? 1));
    this.addLot(code, sku, t, LOC.plant);
    return { tlc: code, sku, cases, out: this.lot(code, sku, 'output', cases, 'CA') };
  }

  /** plant → DC(s) the next morning → a subset of each DC's stores. */
  distribute(f: { tlc: string; sku: Sku; cases: number }, transformT: number, dcs: string[], storeRange: [number, number]): void {
    const shipDay = Math.floor(transformT / DAY) + 1;
    const first = Math.round((f.cases * this.rng.int(40, 60)) / 100);
    const split = dcs.length === 2 ? [first, f.cases - first] : [f.cases];
    dcs.forEach((dc, i) => {
      const cases = split[i] ?? 0;
      if (cases <= 0) return;
      const st = at(shipDay, this.rng.int(5, 7), this.rng.int(0, 59));
      const asn = this.ref(`ASN-HC-${ymd(st)}-`, 2, 1);
      const src = { tlc_source: this.gln(LOC.plant) };
      const kdes = { ref_doc_type: 'ASN', ref_doc_number: asn, bol: this.ref('BOL-HC-', 6, 200001), ...src };
      if (this.move(st, LOC.plant, dc, this.lot(f.tlc, f.sku, 'subject', cases, 'CA'), kdes, ['plantShip', 'dcReceive'], [60, 150]) === undefined) return;
      const pool = this.storesOf(dc);
      const k = Math.min(cases, this.rng.int(storeRange[0], Math.min(storeRange[1], pool.length - 2)));
      const stores = this.rng.sample(pool, k);
      const weights = stores.map(() => this.rng.int(1, 10));
      const total = weights.reduce((a, b) => a + b, 0);
      const extra = cases - k;
      const parts = weights.map((w) => 1 + Math.floor((extra * w) / total));
      parts[0] = (parts[0] ?? 0) + cases - parts.reduce((a, b) => a + b, 0);
      const storeDay = shipDay + (this.rng.chance(0.5) ? 0 : 1);
      stores.forEach((store, j) => {
        const t = at(storeDay, this.rng.int(11, 15), this.rng.int(0, 59)); // after the DC receive (by 10:29)
        const bol = this.storeBol(dc, store, storeDay);
        this.move(t, dc, store, this.lot(f.tlc, f.sku, 'subject', parts[j] ?? 1, 'CA'), { ref_doc_type: 'BOL', ref_doc_number: bol, ...src }, ['dcShip', 'storeReceive'], [45, 180]);
      });
    });
  }
}

interface PoolLot { tlc: string; sku: 'ROM' | 'GRL'; remaining: number }

/** Generic production for one plant day: garden-kit lines first (GRL + ROM + CAR), then romaine lines. */
function produce(g: Generator, day: number, pool: PoolLot[]): void {
  const { rng } = g;
  const roms = pool.filter((p) => p.sku === 'ROM');
  for (const grl of pool.filter((p) => p.sku === 'GRL' && p.remaining > 0)) {
    const t = at(day, rng.int(9, 15), rng.int(0, 59));
    const rom = [...roms].sort((a, b) => b.remaining - a.remaining)[0];
    const romLb = rom ? Math.min(rom.remaining, Math.round((grl.remaining * rng.int(20, 30)) / 100)) : 0;
    const car = g.carrot(t, Math.round((grl.remaining * rng.int(12, 20)) / 100));
    const inputs = [g.lot(grl.tlc, 'GRL', 'input', grl.remaining, 'LB'), ...(rom && romLb > 0 ? [g.lot(rom.tlc, 'ROM', 'input', romLb, 'LB')] : []), car.input];
    const inLb = inputs.reduce((s, l) => s + (l.quantityLb ?? 0), 0);
    const out = g.finished('GDK', (inLb * rng.int(80, 92)) / 100, t);
    grl.remaining = 0;
    if (rom) rom.remaining -= romLb;
    if (g.transform(t, inputs, [out.out], car.kdes)) g.distribute(out, t, pickDcs(rng), [7, 20]);
  }
  const left = rng.sample(roms.filter((r) => r.remaining > 0), roms.length);
  while (left.length > 0) {
    const batch = left.splice(0, left.length >= 2 && rng.chance(0.3) ? 2 : 1);
    const t = at(day, rng.int(9, 15), rng.int(0, 59));
    const inputs = batch.map((r) => g.lot(r.tlc, 'ROM', 'input', r.remaining, 'LB'));
    for (const r of batch) r.remaining = 0;
    const outLb = (inputs.reduce((s, l) => s + (l.quantityLb ?? 0), 0) * rng.int(80, 92)) / 100;
    const skus: ('CSK' | 'SRM')[] = rng.chance(0.55) ? ['CSK', 'SRM'] : [rng.chance(0.6) ? 'CSK' : 'SRM'];
    const share = skus.length === 2 ? rng.int(40, 70) / 100 : 1;
    const outs = skus.map((sku, i) => g.finished(sku, outLb * (i === 0 ? share : 1 - share), t));
    if (g.transform(t, inputs, outs.map((o) => o.out))) for (const o of outs) g.distribute(o, t, pickDcs(rng), [7, 20]);
  }
}

const pickDcs = (rng: Rng): string[] => (rng.chance(0.4) ? [LOC.northgate, LOC.southmere] : [rng.pick([LOC.northgate, LOC.southmere])]);

/**
 * Patient Zero: TLC-ROM-0412 (Marrow Field, 2026-11-23, 4,200 LB) feeds transforms on 11-24 and 11-25.
 * Left out on purpose (fax-only, samples/fax_coa_synthetic.txt): its cool event and cooler→plant ship.
 */
function scenarioHarvest(g: Generator): void {
  const day = dayIndexOf('2026-11-23');
  const tlc = g.claim(SCENARIO_TLC);
  g.harvest(tlc, 'ROM', LOC.marrow, 4200, at(day, 7, 30));
  const l = g.lot(tlc, 'ROM', 'subject', 4200, 'LB');
  const src = { tlc_source: g.gln(LOC.marrow) };
  const bol = g.ref('BOL-MF-', 6, 200001);
  const kdes = { ref_doc_type: 'BOL', ref_doc_number: bol, ...src };
  g.emit({ t: at(day, 16, 45), cteType: 'ship', locationId: LOC.marrow, fromLocationId: LOC.marrow, toLocationId: LOC.coldharbour, lots: [l], kdes }, 'farmShip');
  g.emit({ t: at(day, 18, 40), cteType: 'receive', locationId: LOC.coldharbour, fromLocationId: LOC.marrow, toLocationId: LOC.coldharbour, lots: [l], kdes }, 'coolerReceive');
  g.emit(
    {
      t: at(day + 1, 7, 10),
      cteType: 'receive',
      locationId: LOC.plant,
      fromLocationId: LOC.coldharbour,
      toLocationId: LOC.plant,
      lots: [l],
      kdes: { ref_doc_type: 'BOL', ref_doc_number: 'BOL-CH-220417', ...src },
    },
    'plantReceive',
  );
}

function takeGrl(pool: PoolLot[], lb: number): PoolLot | undefined {
  const grl = pool.find((p) => p.sku === 'GRL' && p.remaining > lb);
  if (grl) grl.remaining -= lb;
  return grl;
}

function scenarioProduction(g: Generator, day: number, pool: PoolLot[]): void {
  const d24 = dayIndexOf('2026-11-24');
  const rom = (lb: number) => g.lot(SCENARIO_TLC, 'ROM', 'input', lb, 'LB');
  if (day === d24) {
    // 11-24 line 1: output beyond the 2% tolerance (the planted mass-balance flag)
    const t1 = at(day, 10, 20);
    const csk = g.finished('CSK', 990, t1);
    const srm = g.finished('SRM', 744, t1);
    g.transform(t1, [rom(1640)], [csk.out, srm.out]);
    const t2 = at(day, 11, 40);
    const grl = takeGrl(pool, 380);
    const car = g.carrot(t2, 160);
    const inputs = [...(grl ? [g.lot(grl.tlc, 'GRL', 'input', 380, 'LB')] : []), rom(405), car.input];
    const gdk = g.finished('GDK', inputs.reduce((s, l) => s + (l.quantityLb ?? 0), 0) * 0.86, t2);
    g.transform(t2, inputs, [gdk.out], car.kdes);
    // through both DCs to a subset of stores
    g.distribute(csk, t1, [LOC.northgate, LOC.southmere], [4, 9]);
    g.distribute(srm, t1, [LOC.northgate], [4, 9]);
    g.distribute(gdk, t2, [LOC.southmere], [4, 9]);
  } else if (day === d24 + 1) {
    // 11-25: exactly the three lots the 856 and CSV samples carry; no downstream events in the seed
    const [cskTlc, gdkTlc, srmTlc] = SCENARIO_LIVE_TLCS;
    const t3 = at(day, 10, 5);
    const csk = g.finished('CSK', 1080, t3, cskTlc);
    const srm = g.finished('SRM', 600, t3, srmTlc);
    g.transform(t3, [rom(1955)], [csk.out, srm.out]);
    const t4 = at(day, 11, 30);
    const grl = takeGrl(pool, 340);
    const car = g.carrot(t4, 160);
    const gdk = g.finished('GDK', 600, t4, gdkTlc);
    g.transform(t4, [...(grl ? [g.lot(grl.tlc, 'GRL', 'input', 340, 'LB')] : []), rom(200), car.input], [gdk.out], car.kdes);
  }
}

/** One store receipt of a TLC that no other record knows (orphan, created as the ingest boundary would). */
function orphanReceipt(g: Generator): void {
  const { rng } = g;
  const day = dayIndexOf('2026-11-05') + rng.int(0, 15);
  const store = rng.pick(g.storesOf(LOC.southmere));
  const t = at(day, rng.int(7, 11), rng.int(0, 59));
  g.addLot(g.claim(SEED_ORPHAN_TLC), 'CSK', t, undefined, true);
  g.emit(
    {
      t,
      cteType: 'receive',
      locationId: store,
      fromLocationId: LOC.southmere,
      toLocationId: store,
      lots: [g.lot(SEED_ORPHAN_TLC, 'CSK', 'subject', 6, 'CA')],
      kdes: { ref_doc_type: 'BOL', ref_doc_number: g.storeBol(LOC.southmere, store, day), tlc_source: g.gln(LOC.plant) },
    },
    'storeReceive',
    { sourceFormat: 'csv', confidence: 1 },
  );
}

export function generateSeed(seed: number = DEFAULT_SEED): Dataset {
  const g = new Generator(seed);
  const scenarioDay = dayIndexOf('2026-11-23');
  const pools = new Map<number, PoolLot[]>();
  const receive = (day: number, farm: string, sku: 'ROM' | 'GRL', lb: number) => {
    const tlc = g.rawLot(day, farm, sku, lb);
    if (!tlc) return;
    const list = pools.get(day + 1) ?? [];
    list.push({ tlc, sku, remaining: lb });
    pools.set(day + 1, list);
  };
  for (let day = 0; day < TIMELINE_DAYS; day++) {
    if (day === scenarioDay) scenarioHarvest(g);
    else {
      receive(day, LOC.marrow, 'ROM', g.rng.int(30, 50) * 100);
      if (g.rng.chance(0.15)) receive(day, LOC.marrow, 'ROM', g.rng.int(20, 35) * 100);
    }
    receive(day, LOC.ashgrove, 'ROM', g.rng.int(20, 45) * 100);
    if (g.rng.chance(0.6)) receive(day, LOC.ashgrove, 'GRL', g.rng.int(20, 40) * 100);
    receive(day, LOC.wickerby, 'GRL', g.rng.int(20, 40) * 100);
  }
  for (let day = 1; day < TIMELINE_DAYS; day++) {
    const pool = pools.get(day) ?? [];
    scenarioProduction(g, day, pool);
    produce(g, day, pool);
  }
  orphanReceipt(g);

  const drafts = g.drafts.map((d, i) => ({ d, i })).sort((a, b) => a.d.t - b.d.t || a.i - b.i);
  const events: CanonicalEvent[] = drafts.map(({ d }, i) => ({
    id: `ev-${pad(i + 1, 5)}`,
    tenantId: DEMO_TENANT,
    cteType: d.cteType,
    epcisType: EPCIS_TYPE_FOR_CTE[d.cteType],
    eventTime: isoAt(d.t),
    locationId: d.locationId,
    ...(d.fromLocationId ? { fromLocationId: d.fromLocationId } : {}),
    ...(d.toLocationId ? { toLocationId: d.toLocationId } : {}),
    lots: d.lots.map((l) => ({ ...l })),
    kdes: { ...d.kdes },
    sourceFormat: d.sourceFormat,
    confidence: d.confidence,
  }));
  return { locations: g.locations, lots: [...g.lots.values()], events, products: [...PRODUCTS], partners: [...PARTNERS] };
}
