import type { Metadata } from 'next';
import { Radar } from '@/components/radar/Radar';

export const metadata: Metadata = { title: 'Recall Radar' };

export default function RadarPage() {
  return <Radar />;
}
