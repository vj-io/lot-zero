import type { Metadata } from 'next';
import { SCENARIO_TLC } from '@lotzero/seed';
import { WorkspaceLoader } from '@/components/seance/WorkspaceLoader';

export const metadata: Metadata = { title: 'Workspace' };

const TLC_RE = /^[^\u0000-\u001f\u007f]{1,80}$/;

/** `?tlc=` preselects a lot; `?lots=a,b,c` adds the radar's candidate lots as switchable chips. */
export default async function SeancePage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await searchParams;
  const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v)?.trim();
  const tlc = one(sp.tlc);
  const lots = (one(sp.lots) ?? '')
    .split(',')
    .map((s) => s.trim())
    .filter((s) => TLC_RE.test(s))
    .slice(0, 100);
  const initialTlc = tlc && TLC_RE.test(tlc) ? tlc : (lots[0] ?? SCENARIO_TLC);
  return <WorkspaceLoader initialTlc={initialTlc} scenarioTlc={SCENARIO_TLC} candidates={lots} />;
}
