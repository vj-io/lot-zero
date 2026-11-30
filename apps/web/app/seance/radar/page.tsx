import type { Metadata } from 'next';
import { SCENARIO_TLC } from '@lotzero/seed';
import { Radar } from '@/components/radar/Radar';

export const metadata: Metadata = { title: 'Recall Radar' };

export default function RadarPage() {
  return <Radar patientZero={SCENARIO_TLC} />;
}
