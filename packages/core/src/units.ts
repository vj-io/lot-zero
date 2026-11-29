import type { Product } from './model';
import { err, ok, type Result } from './result';

// Canonical unit: pounds. Every conversion goes through here (.kiro/steering/tech.md).
export const LB_PER_KG = 2.2046226218;
export const LB_PER_OZ = 1 / 16;

export type UnitError = { code: 'UNKNOWN_UOM' | 'MISSING_PRODUCT_WEIGHT'; uom: string; message: string };

/**
 * Convert a quantity to pounds. LB, KG and OZ convert directly; CA (case) and EA (each) need the
 * product master's case/each weight.
 */
export function toPounds(quantity: number, uom: string, product?: Pick<Product, 'caseWeightLb' | 'eachWeightLb'>): Result<number, UnitError> {
  const u = uom.trim().toUpperCase();
  switch (u) {
    case 'LB':
    case 'LBS':
      return ok(quantity);
    case 'KG':
      return ok(quantity * LB_PER_KG);
    case 'OZ':
      return ok(quantity * LB_PER_OZ);
    case 'CA':
    case 'CS':
      return product?.caseWeightLb !== undefined
        ? ok(quantity * product.caseWeightLb)
        : err({ code: 'MISSING_PRODUCT_WEIGHT', uom: u, message: `No case weight for this product; cannot convert ${u} to LB` });
    case 'EA':
      return product?.eachWeightLb !== undefined
        ? ok(quantity * product.eachWeightLb)
        : err({ code: 'MISSING_PRODUCT_WEIGHT', uom: u, message: `No each weight for this product; cannot convert ${u} to LB` });
    default:
      return err({ code: 'UNKNOWN_UOM', uom: u, message: `Unknown unit of measure "${uom}"` });
  }
}

/** Round pounds for display and comparison stability (0.01 lb). */
export const roundLb = (lb: number): number => Math.round(lb * 100) / 100;
