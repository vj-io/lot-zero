import { err, ok, type Result } from '@lotzero/core';
import { TZ_OFFSET } from '../common';

const OFFSET_SECONDS = 8 * 3600; // TZ_OFFSET is -08:00
const MAX_SECONDS = 253_402_300_799; // 9999-12-31T23:59:59Z

/** Unix seconds to ISO 8601 with the demo offset (-08:00), e.g. 1795939200 gives "2026-11-29T00:00:00-08:00". */
export function unixToIso(seconds: number): Result<string, string> {
  if (!Number.isFinite(seconds) || seconds < 0) return err('Unix time must be a finite, non-negative number');
  const s = Math.floor(seconds);
  if (s > MAX_SECONDS) return err('Unix time is out of range');
  const local = new Date((s - OFFSET_SECONDS) * 1000);
  if (Number.isNaN(local.getTime())) return err('Unix time is out of range');
  return ok(`${local.toISOString().slice(0, 19)}${TZ_OFFSET}`);
}
