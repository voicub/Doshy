'use client';
import dynamic from 'next/dynamic';
import { useSkyChartUi } from '@/features/sky/application/sky-chart-ui.store';
const SkyChart = dynamic(() => import('./sky-chart'), { ssr: false });
export default function SkyChartHost() {
  const open = useSkyChartUi((s) => s.open);
  return open ? <SkyChart onClose={() => useSkyChartUi.getState().close()} /> : null;
}
