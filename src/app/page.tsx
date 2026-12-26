'use client';
import dynamic from 'next/dynamic';
import BootSplash from './_shell/boot-splash';

// Plan lives in localStorage and three.js needs the browser, so skip SSR. AppRoot picks the dashboard, or the 3D scene alone for `?embed=1`.
const AppRoot = dynamic(() => import('./_shell/app-root'), {
  ssr: false,
  loading: () => <BootSplash />,
});

export default function Page() {
  return <AppRoot />;
}
