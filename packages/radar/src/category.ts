// Category leads (BFS-R9): a public enforcement report that names a food the dataset carries (romaine, lettuce, carrot,
// salad kit …) but matches none of its trading partners or products. A lead says "check whether you carry this", never
// "this is your supplier". Pure: no fetch, no cache, no model; the commodities come from the dataset's own product names.
import type { Product, RadarReport } from '@lotzero/core';

export interface CategoryLead {
  report: RadarReport;
  /** the commodity that matched, singular and lower case: "romaine", "lettuce", "carrot", "salad kit" */
  commodity: string;
}

// words that describe a pack or a preparation, not the food itself
const NOT_A_COMMODITY = new Set(['whole', 'head', 'heads', 'oz', 'lb', 'lbs', 'each', 'case', 'ct', 'count', 'shredded', 'chopped', 'fresh', 'green', 'leaf', 'red', 'baby', 'caesar', 'garden', 'kit', 'kits', 'and', 'with', 'of']);

const singular = (w: string): string => (w.length > 3 && w.endsWith('s') && !w.endsWith('ss') ? w.slice(0, -1) : w);
const escape = (s: string): string => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Commodities of the dataset, in product order: name words minus pack and preparation words, singular; "… Kit" adds "salad kit". */
export function commoditiesOf(products: readonly Pick<Product, 'name'>[]): string[] {
  const out: string[] = [];
  const add = (c: string) => {
    if (!out.includes(c)) out.push(c);
  };
  for (const p of products) {
    const words = p.name.toLowerCase().replace(/[^a-z\s]/g, ' ').split(/\s+/).filter(Boolean);
    for (const w of words) if (!NOT_A_COMMODITY.has(w)) add(singular(w));
    if (words.includes('kit')) add('salad kit');
  }
  return out;
}

/**
 * Reports (the radar's `others`: those that matched no partner or product) whose product description names a commodity of
 * `products`, as a whole word in any case, singular or plural. The first commodity in product order is named. Input order kept.
 */
export function categoryLeads(reports: readonly RadarReport[], products: readonly Pick<Product, 'name'>[]): CategoryLead[] {
  const patterns = commoditiesOf(products).map((c) => ({ c, re: new RegExp(`\\b${c.split(' ').map((w) => `${escape(w)}s?`).join('\\s+')}\\b`, 'i') }));
  if (!patterns.length) return [];
  const leads: CategoryLead[] = [];
  for (const report of reports) {
    const hit = patterns.find((p) => p.re.test(report.productDescription));
    if (hit) leads.push({ report, commodity: hit.c });
  }
  return leads;
}
