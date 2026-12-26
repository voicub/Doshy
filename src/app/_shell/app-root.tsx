'use client';
import dynamic from 'next/dynamic';
import { parseEmbed } from '@/core/utils/embed.utils';
import BootSplash from './boot-splash';
import OpenRoom from './open-room';

// Loaded on demand so an embedded view (`?embed=1`) never downloads the panels, the catalog or the editor.
const Dashboard = dynamic(() => import('./dashboard'), {
  ssr: false,
  loading: () => <BootSplash />,
});
const EmbedDashboard = dynamic(() => import('./embed-dashboard'), { ssr: false });

/** The page: the whole dashboard, or only the 3D scene when the address says `?embed=1`. Browser only (the page loads it with `ssr: false`). */
export default function AppRoot() {
  return parseEmbed(location.search).embed ? (
    <EmbedDashboard />
  ) : (
    <>
      <Dashboard />
      <OpenRoom />
    </>
  );
}
